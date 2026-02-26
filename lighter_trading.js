(function() {
    'use strict';
    
    // ==================== 配置参数 ====================
    // 通过 URL 参数或 window.LIGHTER_DIRECTION 指定方向: 'long_first' (默认) 或 'short_first'
    const DIRECTION = (window.LIGHTER_DIRECTION || 'long_first').toLowerCase();
    const isLongFirst = DIRECTION !== 'short_first';

    // 脚本控制
    let isRunning = true;
    let iteration = 0;
    let currentPosition = null; // 'long' | 'short' | null

    // 交易策略配置
    const config = {
        // 重试设置
        maxRetries: 99,
        retryDelay: 1000, // 重试延迟(毫秒)
        
        // 时间控制
        sleepDuration: isLongFirst ? 6500000 : 1650000, // 休眠时间(毫秒)
        executionInterval: 60000, // 执行间隔(毫秒)，默认每分钟
        
        // 交易对设置
        longButtonText: '买入 / 做多',
        shortButtonText: '卖出 / 做空',
        submitButtonText: '下达市场订单',
        
        // 按钮样式类
        buttonClass: 'text-gray-0',
        longSubmitClass: 'border-green-8',
        shortSubmitClass: 'border-red-5',
        
        // UI交互延迟
        clickDelay: 500, // 点击后等待UI更新的时间(毫秒)
        
        // 安全限制
        maxIterations: 10000, // 最大迭代次数，防止无限循环
        enableSafetyChecks: true // 启用安全检测
    };

    // 根据方向确定先开/后开的仓位类型
    const firstSide = isLongFirst ? 'long' : 'short';
    const secondSide = isLongFirst ? 'short' : 'long';
    const firstLabel = isLongFirst ? '多' : '空';
    const secondLabel = isLongFirst ? '空' : '多';

    // ==================== 工具函数 ====================
    function formatTime(date) {
        return date.toTimeString().split(' ')[0];
    }
    
    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // 查找按钮函数
    function findButton(text, className) {
        const buttons = Array.from(document.querySelectorAll('button'));
        return buttons.find(btn => 
            btn.textContent.includes(text) && 
            (!className || btn.className.includes(className))
        );
    }

    // ==================== 交易功能 ====================
    async function openPosition(side) {
        const isLong = side === 'long';
        const label = isLong ? '多' : '空';
        const btnText = isLong ? config.longButtonText : config.shortButtonText;
        const submitClass = isLong ? config.longSubmitClass : config.shortSubmitClass;

        console.log(`尝试开${label}仓...`);
        
        const btn = findButton(btnText, config.buttonClass);
        if (!btn) {
            throw new Error(`未找到做${label}按钮`);
        }
        btn.click();

        await sleep(config.clickDelay);

        const submitBtn = findButton(config.submitButtonText, submitClass);
        if (!submitBtn) {
            throw new Error(`未找到做${label}提交按钮`);
        }
        
        if (submitBtn.disabled) {
            throw new Error(`做${label}提交按钮不可用`);
        }

        submitBtn.click();
             console.log(`开${label}仓成功`);
        return true;
    }

    // 带重试的开仓函数
    async function openPositionWithRetry(side) {
        const label = side === 'long' ? '多' : '空';
        let lastError = null;

        for (let attempt = 1; attempt <= config.maxRetries; attempt++) {
            try {
                await openPosition(side);
                currentPosition = side;
                return true;
            } catch (error) {
                lastError = error;
                console.error(`第${attempt}次开${label}仓失败:`, error.message);
                
                if (attempt < config.maxRetries) {
                    console.log(`等待${config.retryDelay/1000}秒后重试...`);
                    await sleep(config.retryDelay);
                }
            }
        }

        console.error(`开${label}仓失败，已达到最大重试次数`);
        throw lastError;
    }

    // ==================== 主逻辑 ====================
    async function executeTradingCycle() {
        iteration++;
        const now = new Date();
        const currentTime = formatTime(now);

        // 安全检查
        if (config.enableSafetyChecks && iteration > config.maxIterations) {
            console.error(`达到最大迭代次数 ${config.maxIterations}，停止脚本`);
            isRunning = false;
            return;
        }

        try {
            // 整点开第一个方向的仓
            console.log(`[${currentTime}] 第${iteration}次执行 - 开${firstLabel}仓`);
            await openPositionWithRetry(firstSide);
            
            // 休眠
            console.log(`[${currentTime}] 开${firstLabel}仓成功，开始休眠${config.sleepDuration/1000}秒...`);
            await sleep(config.sleepDuration);
            console.log(`[${formatTime(new Date())}] 休眠结束`);

            // 休眠结束后开反向仓
            console.log(`[${formatTime(new Date())}] 开${secondLabel}仓`);
            await openPositionWithRetry(secondSide);

        } catch (error) {
            console.error(`[${currentTime}] 交易周期执行失败:`, error);
        }
    }

    async function mainLoop() {
        console.log('反向交易脚本开始运行...');
        console.log(`策略: 整点开${firstLabel}仓 → 休眠${config.sleepDuration/1000}秒 → 开${secondLabel}仓`);
        console.log('配置参数:', config);
        
        while (isRunning) {
            const now = new Date();
            
            const nextMinute = new Date(now);
            nextMinute.setMinutes(nextMinute.getMinutes() + 1);
            nextMinute.setSeconds(0);
            nextMinute.setMilliseconds(0);
            
            const waitTime = nextMinute.getTime() - Date.now();
            
            if (waitTime > 0) {
                console.log(`[${formatTime(now)}] 等待下一分钟整点，剩余 ${Math.round(waitTime/1000)} 秒`);
                await sleep(waitTime);
            }
            
            await executeTradingCycle();
        }
    }
    
    // ==================== 启动与控制 ====================
    mainLoop().catch(error => {
        console.error('脚本运行出错:', error);
    });
    
    window.stopReverseTrading = function() {
        isRunning = false;
        currentPosition = null;
        console.log('反向交易脚本已停止');
    };
    
    window.getReverseTradingStatus = function() {
        return { isRunning, iteration, currentPosition, config, direction: DIRECTION };
    };

    window.updateTradingConfig = function(newConfig) {
        Object.assign(config, newConfig);
        console.log('配置已更新:', config);
    };
    
    console.log(`反向自动交易脚本已启动 (方向: ${DIRECTION})`);
    console.log(`策略: 每分钟整点开${firstLabel}仓，休眠后开${secondLabel}仓`);
    console.log('使用方法: window.LIGHTER_DIRECTION = "long_first" 或 "short_first"');
    console.log('控制命令:');
    console.log('  - stopReverseTrading(): 停止脚本');
    console.log('  - getReverseTradingStatus(): 获取当前状态');
    console.log('  - updateTradingConfig({}): 更新配置');
})();
