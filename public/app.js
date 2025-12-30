import { GameEngine } from './game-engine.js';

let currentGame = null;

document.addEventListener('DOMContentLoaded', () => {
    const generateBtn = document.getElementById('generate-btn');
    const promptInput = document.getElementById('game-prompt');
    const loadingDiv = document.getElementById('loading');
    const errorDiv = document.getElementById('error');
    const gameControls = document.getElementById('game-controls');
    const resetBtn = document.getElementById('reset-btn');
    const gameInfo = document.getElementById('game-info');
    const gameTitle = document.getElementById('game-title');
    const gameType = document.getElementById('game-type');

    generateBtn.addEventListener('click', async () => {
        const prompt = promptInput.value.trim();
        
        if (!prompt) {
            showError('Please enter a game description');
            return;
        }

        // Show loading state
        loadingDiv.classList.remove('hidden');
        errorDiv.classList.add('hidden');
        generateBtn.disabled = true;
        
        // Update loading text
        const loadingText = document.getElementById('loading-text');
        const textureProgress = document.getElementById('texture-progress');
        const textureStatus = document.getElementById('texture-status');
        const progressFill = document.getElementById('progress-fill');
        const textureEstimate = document.getElementById('texture-estimate');
        
        if (loadingText) loadingText.textContent = 'Generating game configuration...';
        if (textureProgress) textureProgress.classList.add('hidden');

        try {
            const response = await fetch('/api/generate-game', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ prompt }),
            });

            // Show texture generation progress
            if (loadingText) loadingText.textContent = 'Game configuration ready! Generating textures...';
            if (textureProgress) {
                textureProgress.classList.remove('hidden');
                if (textureStatus) textureStatus.textContent = 'Starting texture generation...';
                if (textureEstimate) textureEstimate.textContent = 'Estimated time: 1-2 minutes (3-4 textures)';
            }

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to generate game');
            }

            // Hide loading, show game
            loadingDiv.classList.add('hidden');
            gameControls.classList.remove('hidden');
            gameInfo.classList.remove('hidden');
            
            // Show texture generation summary
            if (data.texturesGenerated !== undefined) {
                console.log(`✅ Game loaded with ${data.texturesGenerated} textures generated`);
            }

            // Update game info
            gameTitle.textContent = data.gameConfig.title;
            gameType.textContent = data.gameConfig.type;
            
            // Show shooting controls for shooter games
            const shootControl = document.getElementById('shoot-control');
            if (data.gameConfig.type === 'shooter' && shootControl) {
                shootControl.classList.remove('hidden');
            } else if (shootControl) {
                shootControl.classList.add('hidden');
            }
            
            // Show objective info
            const objectiveInfo = document.getElementById('objective-info');
            if (data.gameConfig.mechanics?.objective && objectiveInfo) {
                objectiveInfo.textContent = `Objective: ${data.gameConfig.mechanics.objective}`;
                objectiveInfo.classList.remove('hidden');
            } else if (objectiveInfo) {
                objectiveInfo.classList.add('hidden');
            }
            
            // Show AI status if available
            if (data.aiPowered) {
                const gameInfoDiv = document.getElementById('game-info');
                if (!gameInfoDiv.querySelector('.ai-badge')) {
                    const aiBadge = document.createElement('span');
                    aiBadge.className = 'ai-badge';
                    aiBadge.textContent = '🤖 AI Powered';
                    aiBadge.style.cssText = 'display: inline-block; margin-left: 10px; padding: 4px 8px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; border-radius: 12px; font-size: 0.8em;';
                    gameTitle.parentElement.appendChild(aiBadge);
                }
            }

            // Initialize game
            if (currentGame) {
                currentGame.dispose();
            }
            
            currentGame = new GameEngine(data.gameConfig);
            currentGame.init();
            
            // Store reference to gameConfig for texture updates
            window.currentGameConfig = data.gameConfig;
            window.currentGameEngine = currentGame;

        } catch (error) {
            console.error('Error:', error);
            showError(error.message || 'Failed to generate game. Please try again.');
            loadingDiv.classList.add('hidden');
        } finally {
            generateBtn.disabled = false;
        }
    });

    resetBtn.addEventListener('click', () => {
        if (currentGame) {
            currentGame.reset();
        }
    });

    // Allow Enter key to generate (Ctrl+Enter for new line)
    promptInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.ctrlKey) {
            generateBtn.click();
        }
    });

    function showError(message) {
        errorDiv.textContent = message;
        errorDiv.classList.remove('hidden');
    }
});

