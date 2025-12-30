# AI Game Generator

A full-stack web application that generates playable 3D games from natural language prompts using AI. Describe your game idea in plain English, and watch it come to life in your browser.

![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=flat&logo=express&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat&logo=threedotjs&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat&logo=javascript&logoColor=black)

## Features

- **Text-to-Game Generation** - Describe your game in natural language and get a playable 3D game
- **AI-Powered Design** - Uses GitHub Models API (GPT-4o-mini) for intelligent game configuration
- **3D Graphics Engine** - Built with Three.js for real-time 3D rendering
- **Multiple Game Types** - Supports platformers, racing, shooters, puzzles, and adventure games
- **Dynamic Content** - Auto-generates objects, enemies, collectibles, and goals based on prompts
- **AI Textures** - Optional AI-generated textures via Pollinations AI
- **Fallback System** - Rule-based generation when AI is unavailable

## Tech Stack

| Category | Technology |
|----------|------------|
| **Backend** | Node.js, Express.js |
| **Frontend** | Vanilla JavaScript (ES6 modules) |
| **3D Engine** | Three.js |
| **AI Integration** | GitHub Models API (GPT-4o-mini) |
| **Image Generation** | Pollinations AI |

## How It Works

1. User enters a game description (e.g., "A platformer with jumping cubes and coins")
2. AI analyzes the prompt and generates a complete game configuration
3. The configuration includes: game type, player settings, objects, enemies, collectibles, and goals
4. Three.js renders the 3D game world in real-time
5. Player can immediately play the generated game

## Game Controls

- **WASD / Arrow Keys** - Movement
- **Space** - Jump
- **Mouse** - Look around (click to enable)

## Getting Started

```bash
# Clone the repository
git clone https://github.com/qajoaomac/Projectaigames.git
cd Projectaigames

# Install dependencies
npm install

# Set up environment variables (optional - works without)
cp .env.example .env
# Add your GITHUB_TOKEN for AI features

# Start the server
npm start

# Open http://localhost:3000
```

## Project Structure

```
Projectaigames/
├── server/
│   └── index.js          # Express server, AI integration, game generation
├── public/
│   ├── index.html        # Main page
│   ├── app.js            # Frontend logic
│   ├── game-engine.js    # Three.js game engine
│   └── styles.css        # Styling
└── package.json
```

## Architecture

The application uses a multi-pass AI generation system:
1. **Initial Generation** - Creates base game configuration from prompt
2. **Validation Pass** - Ensures all required elements exist
3. **Finalization** - Optimizes and balances game parameters

When AI is unavailable, a rule-based fallback system parses keywords to generate games.

## License

MIT
