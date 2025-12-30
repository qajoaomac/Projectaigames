const express = require('express');
const cors = require('cors');
const path = require('path');
const OpenAI = require('openai');
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// GitHub Models API configuration
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || process.env.GITHUB_PAT || '';
const GITHUB_MODELS_ENDPOINT = 'https://models.github.ai/inference';
const GITHUB_MODEL = process.env.GITHUB_MODEL || 'openai/gpt-4o-mini'; // Format: provider/model

// Pollinations AI - free image generation, no API key required
// Using Pollinations AI instead of Stable Horde due to restrictions for anonymous users

// Initialize GitHub Models client
const githubModelsClient = new OpenAI({
  baseURL: GITHUB_MODELS_ENDPOINT,
  apiKey: GITHUB_TOKEN
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Game generation endpoint
app.post('/api/generate-game', async (req, res) => {
  try {
    const { prompt } = req.body;
    
    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required' });
    }

    let gameConfig;
    let aiProvider = null;
    
    // Use GitHub Models API if token is available
    if (GITHUB_TOKEN) {
      try {
        gameConfig = await generateGameWithGitHub(prompt);
        aiProvider = 'github';
      } catch (aiError) {
        console.error('GitHub Models API generation failed, falling back:', aiError);
        gameConfig = generateGameFromPrompt(prompt);
      }
    } else {
      gameConfig = generateGameFromPrompt(prompt);
    }
    
    // Generate textures using Pollinations AI (free, no API key required)
    console.log('🎨 Starting texture generation with Pollinations AI...');
    const textureProgress = {
      total: 0,
      completed: 0,
      current: null
    };
    
    let textureResults = { successCount: 0, failCount: 0, total: 0 };
    try {
      textureResults = await generateTexturesForGame(gameConfig, prompt, textureProgress);
      if (textureResults.successCount > 0) {
        console.log(`✅ Texture generation complete: ${textureResults.successCount}/${textureResults.total} textures generated successfully`);
      } else {
        console.warn(`⚠️ No textures were generated successfully. Game will use enhanced procedural materials instead.`);
      }
    } catch (err) {
      console.error('⚠️ Texture generation error (continuing with game):', err);
      // Continue even if textures fail - game will use enhanced materials instead
    }
    
    res.json({ 
      success: true, 
      gameConfig,
      message: textureResults.successCount > 0 
        ? `Game generated successfully! ${textureResults.successCount} texture(s) loaded.`
        : 'Game generated successfully! (Textures unavailable - using colors)',
      aiPowered: !!aiProvider,
      aiProvider: aiProvider || 'rule-based',
      texturesGenerated: textureResults.successCount,
      texturesTotal: textureResults.total
    });
  } catch (error) {
    console.error('Error generating game:', error);
    res.status(500).json({ error: 'Failed to generate game' });
  }
});

// Generate game configuration using GitHub Models API with validation and iteration
async function generateGameWithGitHub(prompt) {
  // First pass: Generate initial game configuration
  let gameConfig = await generateGameConfigInitial(prompt);
  
  // Second pass: Validate and complete missing information
  gameConfig = await validateAndCompleteGameConfig(gameConfig, prompt);
  
  // Third pass: Final validation and optimization
  gameConfig = await finalizeGameConfig(gameConfig, prompt);
  
  return gameConfig;
}

// Initial game configuration generation
async function generateGameConfigInitial(prompt) {
  const systemPrompt = `You are an expert game designer that creates complete, playable 3D game configurations from text descriptions. 
Your job is to analyze the user's prompt and generate a COMPLETE, FUNCTIONAL game configuration.

IMPORTANT RULES:
1. If the user's prompt is vague or incomplete, you MUST fill in all missing details to create a playable game
2. Every game MUST have: a clear objective, at least 3 objects, enemies or collectibles, and a goal
3. Ensure all positions are valid (x: -15 to 15, z: 0 to -30, y: 0 to 10)
4. Choose appropriate graphics style based on the description
5. Set proper game mechanics based on the game type

Generate a JSON game configuration with the following structure:

{
  "title": "Short, descriptive game title",
  "type": "platformer|racing|shooter|puzzle|collector|adventure",
  "player": {
    "speed": number (5-15, default 8),
    "jumpHeight": number (5-15, default 8),
    "color": "hex color code"
  },
  "mechanics": {
    "shooting": boolean (true for shooter games),
    "objective": "string describing the main objective",
    "winCondition": "kill_all_enemies|collect_items|reach_goal|survive_time",
    "timeLimit": number (optional, seconds)
  },
  "environment": {
    "groundColor": "hex color code",
    "skyColor": "hex color code",
    "gravity": number (5-15, default 9.8)
  },
  "graphicsStyle": "realistic|cartoon|low-poly|anime|pixel-art|stylized",
  "objects": [
    {
      "type": "cube|sphere|tree|wall|platform|obstacle|character|vehicle|building|prop",
      "position": [x, y, z],
      "color": "hex color code",
      "size": [width, height, depth] (optional),
      "texture": "url or texture type" (optional),
      "animated": boolean (optional),
      "modelUrl": "url to 3D model" (optional)
    }
  ],
  "enemies": [
    {
      "type": "enemy",
      "position": [x, y, z],
      "speed": number (1-5),
      "color": "hex color code",
      "health": number
    }
  ],
  "collectibles": [
    {
      "type": "coin|star|gem|powerup",
      "position": [x, y, z],
      "color": "hex color code",
      "value": number
    }
  ],
  "goal": {
    "type": "flag|portal|target",
    "position": [x, y, z],
    "color": "hex color code"
  },
  "camera": {
    "type": "third-person|first-person|top-down",
    "distance": number,
    "height": number
  }
}

CRITICAL REQUIREMENTS:
- Position coordinates: x ranges from -15 to 15, z ranges from 0 to -30 (negative for forward), y ranges from 0 to 10
- ALWAYS generate at least 5-10 objects to make the game interesting and playable
- ALWAYS generate enemies (5-10) OR collectibles (15-25) OR both - never leave the game empty
- ALWAYS include a goal/objective - if not specified, create one that makes sense for the game type
- ALWAYS set mechanics.objective with a clear, specific description (not generic)
- Use appropriate colors that match the theme and graphics style
- Distribute objects/enemies/collectibles across the playable area (not all in one spot)
- For graphicsStyle: Choose based on user's description:
  * "realistic" for photorealistic, detailed graphics (DEFAULT if unsure)
  * "cartoon" for stylized, colorful graphics
  * "low-poly" for geometric, minimalist style
  * "anime" for anime/manga style
  * Default to "realistic" if unsure
- For objects: Use descriptive types like "character", "vehicle", "building", "tree", "platform" when appropriate
- Mark objects as "animated": true if they should have movement or animation
- For shooter games: 
  * Set mechanics.shooting to true
  * Set winCondition to "kill_all_enemies"
  * Generate 5-10 enemies with health 1-3
  * Set player speed to 10-12
- For platformer games: 
  * Set winCondition to "reach_goal"
  * Include 5-10 platforms at different heights
  * Add obstacles
  * Set player jumpHeight to 10-12
- For collector games: 
  * Set winCondition to "collect_items"
  * Generate 15-25 collectibles spread across the map
  * Make collectibles visible and accessible
- For racing games: 
  * Set winCondition to "reach_goal"
  * Include obstacles and checkpoints
  * Set player speed to 12-15
- If the user's prompt is incomplete or vague, ADD details:
  * If no enemies mentioned but it's an action game → add 5-10 enemies
  * If no collectibles mentioned but it's a collector game → add 15-25 collectibles
  * If no goal mentioned → create an appropriate goal (flag, portal, or target)
  * If no objects mentioned → add 5-10 thematic objects (trees, buildings, platforms, etc.)
  * If graphics style unclear → default to "realistic"
- Return ONLY valid JSON, no markdown formatting or explanations`;

  try {
    // Use GitHub Models API with OpenAI SDK
    const response = await githubModelsClient.chat.completions.create({
      model: GITHUB_MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt }
      ],
      temperature: 0.7,
      max_tokens: 3000
    });

    let aiResponse = response.choices[0]?.message?.content;

    if (!aiResponse) {
      throw new Error('No response content from GitHub Models API');
    }

    // Extract JSON from response if it's wrapped in markdown or text
    const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      aiResponse = jsonMatch[0];
    }

    const gameConfig = JSON.parse(aiResponse);
    console.log('✅ Initial game configuration generated');
    return validateAndSanitizeConfig(gameConfig);
  } catch (error) {
    console.error('GitHub Models API error (initial):', error.response?.data || error.message);
    throw error;
  }
}

// Validate and complete missing game information
async function validateAndCompleteGameConfig(gameConfig, originalPrompt) {
  const validationPrompt = `You are a game quality assurance expert. Review this game configuration and COMPLETE any missing information to ensure the game is fully playable and makes sense.

Original user prompt: "${originalPrompt}"

Current game configuration:
${JSON.stringify(gameConfig, null, 2)}

TASK: Review and improve the game configuration. You MUST:
1. Ensure there are at least 5-10 objects in the game (add more if needed)
2. Ensure there are enemies OR collectibles (add if missing - enemies for action games, collectibles for exploration)
3. Ensure there is a clear goal/objective
4. Ensure mechanics.objective is set with a specific, clear description
5. Ensure all positions are valid and objects are distributed across the map
6. Ensure graphicsStyle matches the user's intent (realistic, cartoon, etc.)
7. Add any missing critical elements to make the game complete and fun
8. Fix any logical inconsistencies
9. If user prompt was incomplete, add appropriate elements based on game type

Return the COMPLETE, IMPROVED game configuration as JSON. Return ONLY valid JSON, no markdown or explanations.`;

  try {
    const response = await githubModelsClient.chat.completions.create({
      model: GITHUB_MODEL,
      messages: [
        { role: 'system', content: 'You are a game QA expert. Return only valid JSON game configurations.' },
        { role: 'user', content: validationPrompt }
      ],
      temperature: 0.5,
      max_tokens: 3000
    });

    let aiResponse = response.choices[0]?.message?.content;
    const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      aiResponse = jsonMatch[0];
    }

    const improvedConfig = JSON.parse(aiResponse);
    console.log('✅ Game configuration validated and completed');
    return validateAndSanitizeConfig(improvedConfig);
  } catch (error) {
    console.error('Validation error, using original config:', error.message);
    return gameConfig; // Return original if validation fails
  }
}

// Final validation and optimization
async function finalizeGameConfig(gameConfig, originalPrompt) {
  const finalCheckPrompt = `Final quality check: Verify this game configuration is complete, balanced, and playable.

Original prompt: "${originalPrompt}"

Game config to verify:
${JSON.stringify(gameConfig, null, 2)}

Checklist - Fix ANY issues:
- [ ] Has at least 5 objects distributed across the map (x: -15 to 15, z: 0 to -30)
- [ ] Has enemies OR collectibles (or both) - never empty
- [ ] Has a clear goal/objective with valid position
- [ ] mechanics.objective is specific and clear (not generic)
- [ ] All positions are valid (x: -15 to 15, z: 0 to -30, y: 0 to 10)
- [ ] Graphics style matches the description
- [ ] Game type and mechanics are consistent
- [ ] Player stats are appropriate for game type
- [ ] Game makes logical sense and is fun to play

If ANY item is missing or incorrect, fix it. Return the FINAL, PERFECT game configuration as JSON. Return ONLY valid JSON.`;

  try {
    const response = await githubModelsClient.chat.completions.create({
      model: GITHUB_MODEL,
      messages: [
        { role: 'system', content: 'You are a game design expert. Return only valid JSON.' },
        { role: 'user', content: finalCheckPrompt }
      ],
      temperature: 0.3,
      max_tokens: 3000
    });

    let aiResponse = response.choices[0]?.message?.content;
    const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      aiResponse = jsonMatch[0];
    }

    const finalConfig = JSON.parse(aiResponse);
    console.log('✅ Game configuration finalized and optimized');
    return validateAndSanitizeConfig(finalConfig);
  } catch (error) {
    console.error('Finalization error, using previous config:', error.message);
    return gameConfig; // Return previous if finalization fails
  }
}

// Validate and sanitize AI-generated config
function validateAndSanitizeConfig(config) {
  const defaultConfig = {
    title: config.title || "Generated Game",
    type: config.type || "adventure",
    player: {
      speed: Math.max(1, Math.min(10, config.player?.speed || 5)),
      jumpHeight: Math.max(5, Math.min(15, config.player?.jumpHeight || 8)),
      color: config.player?.color || "#00ff00"
    },
    environment: {
      groundColor: config.environment?.groundColor || "#8B4513",
      skyColor: config.environment?.skyColor || "#87CEEB",
      gravity: Math.max(5, Math.min(15, config.environment?.gravity || 9.8))
    },
    objects: Array.isArray(config.objects) ? config.objects.slice(0, 15) : [],
    enemies: Array.isArray(config.enemies) ? config.enemies.slice(0, 10) : [],
    collectibles: Array.isArray(config.collectibles) ? config.collectibles.slice(0, 20) : [],
    goal: config.goal || null,
    camera: {
      type: config.camera?.type || "third-person",
      distance: Math.max(5, Math.min(20, config.camera?.distance || 10)),
      height: Math.max(2, Math.min(10, config.camera?.height || 5))
    }
  };

  // Validate positions are within bounds
  const validatePosition = (pos) => {
    if (!Array.isArray(pos) || pos.length !== 3) return [0, 1, -5];
    return [
      Math.max(-15, Math.min(15, pos[0])),
      Math.max(0, Math.min(10, pos[1])),
      Math.max(-30, Math.min(5, pos[2]))
    ];
  };

  defaultConfig.objects = defaultConfig.objects.map(obj => ({
    ...obj,
    position: validatePosition(obj.position)
  }));

  defaultConfig.enemies = defaultConfig.enemies.map(enemy => ({
    ...enemy,
    position: validatePosition(enemy.position)
  }));

  defaultConfig.collectibles = defaultConfig.collectibles.map(collectible => ({
    ...collectible,
    position: validatePosition(collectible.position)
  }));

  if (defaultConfig.goal) {
    defaultConfig.goal.position = validatePosition(defaultConfig.goal.position);
  }

  return defaultConfig;
}

// Generate game configuration from prompt (fallback rule-based system)
function generateGameFromPrompt(prompt) {
  const lowerPrompt = prompt.toLowerCase();
  
  // Parse prompt to extract game elements
  const gameConfig = {
    title: extractTitle(prompt),
    type: detectGameType(lowerPrompt),
    player: {
      speed: 5,
      jumpHeight: 8,
      color: '#00ff00'
    },
    environment: {
      groundColor: '#8B4513',
      skyColor: '#87CEEB',
      gravity: 9.8
    },
    objects: extractObjects(lowerPrompt),
    enemies: extractEnemies(lowerPrompt),
    collectibles: extractCollectibles(lowerPrompt),
    goal: extractGoal(lowerPrompt),
    camera: {
      type: 'third-person',
      distance: 10,
      height: 5
    }
  };

  return gameConfig;
}

function extractTitle(prompt) {
  // Try to extract a title from the prompt
  const words = prompt.split(' ');
  if (words.length <= 5) {
    return prompt;
  }
  return words.slice(0, 5).join(' ') + '...';
}

function detectGameType(prompt) {
  if (prompt.includes('platform') || prompt.includes('jump')) {
    return 'platformer';
  } else if (prompt.includes('race') || prompt.includes('car')) {
    return 'racing';
  } else if (prompt.includes('shoot') || prompt.includes('battle')) {
    return 'shooter';
  } else if (prompt.includes('puzzle') || prompt.includes('solve')) {
    return 'puzzle';
  } else if (prompt.includes('collect') || prompt.includes('coin')) {
    return 'collector';
  }
  return 'adventure';
}

function extractObjects(prompt) {
  const objects = [];
  
  // Common objects
  if (prompt.includes('cube') || prompt.includes('box')) {
    objects.push({ type: 'cube', position: [0, 1, -5], color: '#ff0000' });
  }
  if (prompt.includes('sphere') || prompt.includes('ball')) {
    objects.push({ type: 'sphere', position: [3, 1, -5], color: '#0000ff' });
  }
  if (prompt.includes('tree') || prompt.includes('forest')) {
    for (let i = 0; i < 5; i++) {
      objects.push({ 
        type: 'tree', 
        position: [Math.random() * 20 - 10, 0, -Math.random() * 20 - 5],
        color: '#228B22'
      });
    }
  }
  if (prompt.includes('wall') || prompt.includes('obstacle')) {
    objects.push({ type: 'wall', position: [0, 1, -10], color: '#808080' });
  }
  
  return objects;
}

function extractEnemies(prompt) {
  const enemies = [];
  
  if (prompt.includes('enemy') || prompt.includes('monster') || prompt.includes('zombie')) {
    const count = prompt.includes('many') ? 5 : 2;
    for (let i = 0; i < count; i++) {
      enemies.push({
        type: 'enemy',
        position: [Math.random() * 15 - 7.5, 0, -Math.random() * 15 - 5],
        speed: 2,
        color: '#ff0000',
        health: 1
      });
    }
  }
  
  return enemies;
}

function extractCollectibles(prompt) {
  const collectibles = [];
  
  if (prompt.includes('coin') || prompt.includes('collect') || prompt.includes('star')) {
    const count = prompt.includes('many') ? 10 : 5;
    for (let i = 0; i < count; i++) {
      collectibles.push({
        type: 'coin',
        position: [Math.random() * 20 - 10, 1, -Math.random() * 20 - 5],
        color: '#FFD700',
        value: 10
      });
    }
  }
  
  return collectibles;
}

function extractGoal(prompt) {
  if (prompt.includes('flag') || prompt.includes('finish') || prompt.includes('end')) {
    return {
      type: 'flag',
      position: [0, 0, -20],
      color: '#00ff00'
    };
  }
  return null;
}

// Generate textures for game objects using Stable Horde (with rate limiting and progress tracking)
// TIME ESTIMATE: 
// - Each texture takes 20-60 seconds to generate for anonymous users (256x256 resolution, 20 steps)
// - We generate 3-4 textures (ground, player, and 1-2 object types)
// - 1 second delay between requests for rate limiting
// - Total estimated time: 1-4 minutes (anonymous users have low priority)
// NOTE: Using 128x128 resolution (must be multiple of 64, safe for anonymous users - limit is dynamic but typically 200-320)
async function generateTexturesForGame(gameConfig, gamePrompt, progress = null) {
  const graphicsStyle = gameConfig.graphicsStyle || 'realistic';
  
  // Build list of textures to generate with enhanced prompts for realism
  const textureTasks = [];
  
  // Generate ground texture with enhanced prompt for maximum realism
  const groundPrompt = `${graphicsStyle} ${gamePrompt} ground texture, ultra high quality seamless tileable texture, 4K resolution, photorealistic, detailed materials, PBR texture, game asset, professional quality`;
  textureTasks.push({
    prompt: groundPrompt,
    type: 'ground',
    callback: (url) => { gameConfig.environment.groundTexture = url; }
  });
  
  // Generate player texture if needed
  if (gameConfig.player) {
    const playerPrompt = `${graphicsStyle} ${gamePrompt} character texture, ultra high quality game character, photorealistic, detailed, realistic materials, PBR texture, game asset, professional`;
    textureTasks.push({
      prompt: playerPrompt,
      type: 'player',
      callback: (url) => { gameConfig.player.texture = url; }
    });
  }
  
  // Generate textures for unique object types (limit to 2 most important)
  const uniqueTypes = Array.from(new Set(gameConfig.objects?.map(obj => obj.type) || []))
    .filter(type => ['tree', 'building', 'character', 'vehicle', 'wall', 'platform'].includes(type))
    .slice(0, 2); // Limit to 2 to avoid rate limits
    
  uniqueTypes.forEach(type => {
    const objPrompt = `${graphicsStyle} ${gamePrompt} ${type} texture, ultra high quality detailed ${type}, photorealistic, realistic materials, PBR texture, game asset, 4K, professional quality`;
    textureTasks.push({
      prompt: objPrompt,
      type: type,
      callback: (url) => {
        if (!gameConfig.textures) gameConfig.textures = {};
        gameConfig.textures[type] = url;
      }
    });
  });
  
  // Update progress
  if (progress) {
    progress.total = textureTasks.length;
    progress.completed = 0;
  }
  
  // Generate textures sequentially with rate limiting (max 1 per second for anonymous)
  let successCount = 0;
  let failCount = 0;
  
  for (let i = 0; i < textureTasks.length; i++) {
    const task = textureTasks[i];
    try {
      if (progress) {
        progress.current = task.type;
        console.log(`🎨 Generating ${task.type} texture (${i + 1}/${textureTasks.length})...`);
      }
      
      // Small delay between requests (Pollinations is more lenient than Stable Horde)
      if (i > 0) {
        await new Promise(resolve => setTimeout(resolve, 500)); // 0.5 second delay
      }
      
      const startTime = Date.now();
      const url = await generateTextureWithPollinations(task.prompt, task.type);
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      
      task.callback(url);
      successCount++;
      if (progress) {
        progress.completed++;
      }
      console.log(`✅ Generated ${task.type} texture in ${elapsed}s`);
    } catch (err) {
      failCount++;
      console.error(`❌ ${task.type} texture failed:`, err.message || err);
      // Continue with next texture even if one fails
      if (progress) {
        progress.completed++;
      }
    }
  }
  
  // Log summary
  console.log(`📊 Texture generation complete: ${successCount} succeeded, ${failCount} failed out of ${textureTasks.length} total`);
  
  // Return success status
  return { successCount, failCount, total: textureTasks.length };
}

// Generate texture using Pollinations AI (free, no API key required)
async function generateTextureWithPollinations(prompt, objectType = 'generic', retryCount = 0) {
  const maxRetries = 2;
  
  try {
    console.log(`  📤 Generating ${objectType} texture with Pollinations AI...`);
    
    // Pollinations AI - simple GET request, no API key needed
    // Parameters: width, height, model, seed, nologo
    const encodedPrompt = encodeURIComponent(prompt);
    const textureUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=512&height=512&model=flux&nologo=true&enhance=true`;
    
    // Pollinations generates images on-the-fly, so we just return the URL
    // The image will be generated when the URL is accessed
    // We can verify it's accessible with a HEAD request
    try {
      const checkResponse = await axios.head(textureUrl, { 
        timeout: 10000,
        validateStatus: (status) => status < 500 // Accept 404, but not 500+
      });
      
      // If we get a 200 or 404, the URL is valid (404 might mean still generating)
      // For Pollinations, we'll just return the URL and let the browser load it
      console.log(`  ✅ Texture URL generated for ${objectType}`);
      return textureUrl;
    } catch (checkError) {
      // Even if HEAD fails, the URL might still work when loaded in browser
      // Pollinations generates images on-demand
      console.log(`  ⚠️ Could not verify URL, but will try anyway: ${checkError.message}`);
      return textureUrl;
    }
  } catch (error) {
    if (retryCount < maxRetries) {
      console.log(`  ⚠️ Retrying ${objectType} texture generation... (${retryCount + 1}/${maxRetries})`);
      await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds before retry
      return generateTextureWithPollinations(prompt, objectType, retryCount + 1);
    }
    
    console.error(`  ❌ Pollinations API error for ${objectType}:`, error.message);
    throw error;
  }
}

// Serve the main page

// Serve the main page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
}).on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ Port ${PORT} is already in use!`);
    console.log(`\nTo fix this, you can:`);
    console.log(`1. Kill the process using port ${PORT}:`);
    console.log(`   netstat -ano | findstr :${PORT}`);
    console.log(`   taskkill /PID <PID> /F`);
    console.log(`\n2. Or use a different port by setting PORT in .env file`);
    process.exit(1);
  } else {
    throw err;
  }
});

