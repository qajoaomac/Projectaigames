import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ToneMapping } from 'three/addons/postprocessing/ToneMapping.js';

export class GameEngine {
    constructor(config) {
        this.config = config;
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.player = null;
        this.objects = [];
        this.enemies = [];
        this.collectibles = [];
        this.goal = null;
        this.keys = {};
        this.mouse = { x: 0, y: 0 };
        this.score = 0;
        this.velocity = new THREE.Vector3();
        this.canJump = true;
        this.clock = new THREE.Clock();
        this.animationId = null;
        this.bullets = [];
        this.lastShotTime = 0;
        this.ammo = 30;
        this.kills = 0;
        this.composer = null; // Post-processing composer
    }

    init() {
        const container = document.getElementById('game-container');
        container.innerHTML = ''; // Clear placeholder

        // Scene setup
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(this.config.environment.skyColor || '#87CEEB');
        this.scene.fog = new THREE.Fog(this.config.environment.skyColor || '#87CEEB', 10, 50);

        // Camera setup
        this.camera = new THREE.PerspectiveCamera(
            75,
            container.clientWidth / container.clientHeight,
            0.1,
            1000
        );
        this.camera.position.set(0, 5, 10);
        this.camera.lookAt(0, 0, 0);

        // Renderer setup with enhanced settings
        this.renderer = new THREE.WebGLRenderer({ 
            antialias: true,
            powerPreference: "high-performance"
        });
        this.renderer.setSize(container.clientWidth, container.clientHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.2;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        container.appendChild(this.renderer.domElement);
        
        // Setup post-processing
        this.setupPostProcessing();

        // Enhanced Lighting
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
        this.scene.add(ambientLight);

        // Main directional light
        const directionalLight = new THREE.DirectionalLight(0xffffff, 1.0);
        directionalLight.position.set(10, 20, 10);
        directionalLight.castShadow = true;
        directionalLight.shadow.mapSize.width = 2048;
        directionalLight.shadow.mapSize.height = 2048;
        directionalLight.shadow.camera.near = 0.5;
        directionalLight.shadow.camera.far = 50;
        directionalLight.shadow.camera.left = -20;
        directionalLight.shadow.camera.right = 20;
        directionalLight.shadow.camera.top = 20;
        directionalLight.shadow.camera.bottom = -20;
        this.scene.add(directionalLight);
        
        // Fill light for better visibility
        const fillLight = new THREE.DirectionalLight(0xffffff, 0.3);
        fillLight.position.set(-5, 5, -5);
        this.scene.add(fillLight);
        
        // Hemisphere light for ambient color
        const hemisphereLight = new THREE.HemisphereLight(0x87CEEB, 0x8B4513, 0.4);
        this.scene.add(hemisphereLight);

        // Create ground
        this.createGround();

        // Create player
        this.createPlayer();

        // Create game objects
        this.config.objects?.forEach(obj => this.createObject(obj));
        this.config.enemies?.forEach(enemy => this.createEnemy(enemy));
        this.config.collectibles?.forEach(collectible => this.createCollectible(collectible));
        if (this.config.goal) {
            this.createGoal(this.config.goal);
        }

        // Event listeners
        this.setupControls();

        // Handle window resize
        window.addEventListener('resize', () => this.onWindowResize());

        // Start game loop
        this.animate();
    }

    createGround() {
        const groundGeometry = new THREE.PlaneGeometry(50, 50, 50, 50); // Much more segments for detail
        
        // Create complex procedural texture for ground
        const createGroundTexture = (color) => {
            const canvas = document.createElement('canvas');
            canvas.width = 1024; // Higher resolution
            canvas.height = 1024;
            const ctx = canvas.getContext('2d');
            
            // Parse color
            const hex = color.replace('#', '');
            const r = parseInt(hex.substr(0, 2), 16);
            const g = parseInt(hex.substr(2, 2), 16);
            const b = parseInt(hex.substr(4, 2), 16);
            
            // Base gradient
            const baseGradient = ctx.createRadialGradient(512, 512, 0, 512, 512, 512);
            baseGradient.addColorStop(0, `rgb(${r}, ${g}, ${b})`);
            baseGradient.addColorStop(1, `rgb(${Math.max(0, r - 40)}, ${Math.max(0, g - 40)}, ${Math.max(0, b - 40)})`);
            ctx.fillStyle = baseGradient;
            ctx.fillRect(0, 0, 1024, 1024);
            
            // Add complex noise pattern
            const imageData = ctx.getImageData(0, 0, 1024, 1024);
            const data = imageData.data;
            for (let y = 0; y < 1024; y++) {
                for (let x = 0; x < 1024; x++) {
                    const idx = (y * 1024 + x) * 4;
                    // Multiple noise layers
                    const noise1 = Math.sin(x * 0.05) * Math.cos(y * 0.05) * 25;
                    const noise2 = Math.sin(x * 0.1 + y * 0.1) * 15;
                    const noise3 = Math.sin(x * 0.02) * Math.sin(y * 0.02) * 20;
                    const noise4 = (Math.random() - 0.5) * 10;
                    const totalNoise = noise1 + noise2 + noise3 + noise4;
                    
                    data[idx] = Math.max(0, Math.min(255, r + totalNoise));
                    data[idx + 1] = Math.max(0, Math.min(255, g + totalNoise));
                    data[idx + 2] = Math.max(0, Math.min(255, b + totalNoise));
                }
            }
            ctx.putImageData(imageData, 0, 0);
            
            // Add subtle grid pattern
            ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.15)`;
            ctx.lineWidth = 1;
            for (let i = 0; i < 1024; i += 64) {
                ctx.beginPath();
                ctx.moveTo(i, 0);
                ctx.lineTo(i, 1024);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(0, i);
                ctx.lineTo(1024, i);
                ctx.stroke();
            }
            
            const texture = new THREE.CanvasTexture(canvas);
            texture.wrapS = THREE.RepeatWrapping;
            texture.wrapT = THREE.RepeatWrapping;
            texture.repeat.set(10, 10);
            texture.anisotropy = 16;
            return texture;
        };
        
        const groundColor = this.config.environment.groundColor || '#8B4513';
        const groundMaterial = new THREE.MeshStandardMaterial({ 
            color: groundColor,
            roughness: 0.9,
            metalness: 0.0,
            map: createGroundTexture(groundColor)
        });
        
        // Load texture if available
        if (this.config.environment.groundTexture) {
            console.log('Loading ground texture:', this.config.environment.groundTexture);
            const textureLoader = new THREE.TextureLoader();
            textureLoader.load(
                this.config.environment.groundTexture,
                (texture) => {
                    console.log('✅ Ground texture loaded successfully');
                    texture.wrapS = THREE.RepeatWrapping;
                    texture.wrapT = THREE.RepeatWrapping;
                    texture.repeat.set(10, 10);
                    texture.anisotropy = 16;
                    groundMaterial.map = texture;
                    groundMaterial.needsUpdate = true;
                },
                undefined,
                (error) => {
                    console.error('❌ Error loading ground texture:', error);
                }
            );
        }
        
        const ground = new THREE.Mesh(groundGeometry, groundMaterial);
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = 0;
        ground.receiveShadow = true;
        this.scene.add(ground);
    }

    createPlayer() {
        const graphicsStyle = this.config.graphicsStyle || 'realistic';
        
        // Create more detailed player based on graphics style
        if (graphicsStyle === 'realistic' || graphicsStyle === 'stylized') {
            // Create a more humanoid shape
            const group = new THREE.Group();
            
            // Body (using cylinder as capsule might not be available)
            const bodyGeometry = new THREE.CylinderGeometry(0.3, 0.3, 0.8, 8);
            const bodyMaterial = new THREE.MeshStandardMaterial({ 
                color: this.config.player.color || '#4a90e2',
                roughness: 0.7,
                metalness: 0.1
            });
            
            // Load player texture if available
            if (this.config.player.texture) {
                console.log('Loading player texture:', this.config.player.texture);
                const textureLoader = new THREE.TextureLoader();
                textureLoader.load(
                    this.config.player.texture,
                    (texture) => {
                        console.log('✅ Player texture loaded successfully');
                        texture.anisotropy = 16;
                        bodyMaterial.map = texture;
                        bodyMaterial.needsUpdate = true;
                    },
                    undefined,
                    (error) => {
                        console.error('❌ Error loading player texture:', error);
                    }
                );
            }
            
            const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
            body.position.y = 0.4; // Center of body at 0.4 (half of 0.8)
            body.castShadow = true;
            group.add(body);
            
            // Head
            const headGeometry = new THREE.SphereGeometry(0.25, 16, 16);
            const headMaterial = new THREE.MeshStandardMaterial({ 
                color: '#ffdbac',
                roughness: 0.8
            });
            const head = new THREE.Mesh(headGeometry, headMaterial);
            head.position.y = 1.0; // Head at 1.0 (0.4 + 0.4 + 0.2)
            head.castShadow = true;
            group.add(head);
            
            this.player = group;
            // Player group position - body center is at 0.4, so group at 0.4 means body bottom is at 0
            this.player.position.set(0, 0.4, 0);
            this.player.userData.isGroup = true;
        } else {
            // Simple box for other styles
            const geometry = new THREE.BoxGeometry(1, 2, 1);
            const material = new THREE.MeshStandardMaterial({ 
                color: this.config.player.color || '#00ff00',
                roughness: 0.5
            });
            this.player = new THREE.Mesh(geometry, material);
            // Box center is at middle, so position at y=1 to have bottom at y=0
            this.player.position.set(0, 1, 0);
        }
        
        if (this.player.castShadow !== undefined) {
            this.player.castShadow = true;
        }
        // Ensure all children cast shadows
        if (this.player instanceof THREE.Group) {
            this.player.children.forEach(child => {
                child.castShadow = true;
            });
        }
        this.scene.add(this.player);
    }

    createObject(objConfig) {
        const graphicsStyle = this.config.graphicsStyle || 'realistic';
        const size = objConfig.size || [1, 1, 1];
        let geometry;
        let material;
        
        // Create complex procedural texture helper with multiple patterns
        const createProceduralTexture = (color, patternType = 'noise') => {
            const canvas = document.createElement('canvas');
            canvas.width = 512; // Higher resolution
            canvas.height = 512;
            const ctx = canvas.getContext('2d');
            
            // Parse color to RGB
            const hex = color.replace('#', '');
            const r = parseInt(hex.substr(0, 2), 16);
            const g = parseInt(hex.substr(2, 2), 16);
            const b = parseInt(hex.substr(4, 2), 16);
            
            // Base gradient
            const gradient = ctx.createLinearGradient(0, 0, 512, 512);
            gradient.addColorStop(0, `rgb(${Math.max(0, r - 20)}, ${Math.max(0, g - 20)}, ${Math.max(0, b - 20)})`);
            gradient.addColorStop(1, `rgb(${Math.min(255, r + 20)}, ${Math.min(255, g + 20)}, ${Math.min(255, b + 20)})`);
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, 512, 512);
            
            if (patternType === 'noise' || patternType === 'default') {
                // Perlin-like noise pattern
                const imageData = ctx.getImageData(0, 0, 512, 512);
                const data = imageData.data;
                for (let y = 0; y < 512; y++) {
                    for (let x = 0; x < 512; x++) {
                        const idx = (y * 512 + x) * 4;
                        // Create wave-like noise pattern
                        const noise1 = Math.sin(x * 0.1) * Math.cos(y * 0.1) * 30;
                        const noise2 = Math.sin(x * 0.05 + y * 0.05) * 20;
                        const noise3 = Math.sin(x * 0.02) * Math.sin(y * 0.02) * 20;
                        const noise4 = (Math.random() - 0.5) * 15;
                        const totalNoise = noise1 + noise2 + noise3 + noise4;
                        
                        data[idx] = Math.max(0, Math.min(255, r + totalNoise));
                        data[idx + 1] = Math.max(0, Math.min(255, g + totalNoise));
                        data[idx + 2] = Math.max(0, Math.min(255, b + totalNoise));
                    }
                }
                ctx.putImageData(imageData, 0, 0);
            } else if (patternType === 'grid') {
                // Grid pattern
                ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.3)`;
                ctx.lineWidth = 2;
                for (let i = 0; i < 512; i += 32) {
                    ctx.beginPath();
                    ctx.moveTo(i, 0);
                    ctx.lineTo(i, 512);
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.moveTo(0, i);
                    ctx.lineTo(512, i);
                    ctx.stroke();
                }
            } else if (patternType === 'dots') {
                // Dot pattern
                ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
                for (let y = 0; y < 512; y += 16) {
                    for (let x = 0; x < 512; x += 16) {
                        if ((x + y) % 32 === 0) {
                            ctx.beginPath();
                            ctx.arc(x, y, 2, 0, Math.PI * 2);
                            ctx.fill();
                        }
                    }
                }
            } else if (patternType === 'brick') {
                // Brick pattern
                ctx.fillStyle = `rgb(${Math.max(0, r - 30)}, ${Math.max(0, g - 30)}, ${Math.max(0, b - 30)})`;
                for (let y = 0; y < 512; y += 32) {
                    const offset = (y / 32) % 2 === 0 ? 0 : 16;
                    for (let x = -offset; x < 512; x += 48) {
                        ctx.fillRect(x, y, 32, 16);
                    }
                }
            }
            
            // Add subtle highlights
            const highlightGradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 200);
            highlightGradient.addColorStop(0, 'rgba(255, 255, 255, 0.2)');
            highlightGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = highlightGradient;
            ctx.fillRect(0, 0, 512, 512);
            
            const texture = new THREE.CanvasTexture(canvas);
            texture.wrapS = THREE.RepeatWrapping;
            texture.wrapT = THREE.RepeatWrapping;
            texture.anisotropy = 16;
            return texture;
        };
        
        // Create materials based on graphics style with texture support
        const createMaterial = (color, textureUrl = null, patternType = 'noise') => {
            const baseColor = color || '#ff0000';
            const procTexture = createProceduralTexture(baseColor, patternType);
            let material;
            
            if (graphicsStyle === 'realistic') {
                material = new THREE.MeshStandardMaterial({ 
                    color: baseColor,
                    roughness: 0.6,
                    metalness: 0.15,
                    map: procTexture, // Use procedural texture
                    emissive: baseColor,
                    emissiveIntensity: 0.05
                });
            } else if (graphicsStyle === 'cartoon' || graphicsStyle === 'stylized') {
                material = new THREE.MeshStandardMaterial({ 
                    color: baseColor,
                    roughness: 0.9,
                    metalness: 0.0,
                    flatShading: true,
                    map: procTexture,
                    emissive: baseColor,
                    emissiveIntensity: 0.15
                });
            } else if (graphicsStyle === 'low-poly') {
                material = new THREE.MeshStandardMaterial({ 
                    color: baseColor,
                    roughness: 0.7,
                    metalness: 0.1,
                    flatShading: true,
                    map: procTexture
                });
            } else {
                material = new THREE.MeshStandardMaterial({ 
                    color: baseColor,
                    roughness: 0.5,
                    metalness: 0.1,
                    map: procTexture,
                    emissive: baseColor,
                    emissiveIntensity: 0.05
                });
            }
            
            // Load texture if available (will override procedural)
            const textureToLoad = textureUrl || (this.config.textures && this.config.textures[objConfig.type]);
            if (textureToLoad) {
                console.log(`Loading texture for ${objConfig.type}:`, textureToLoad);
                const textureLoader = new THREE.TextureLoader();
                textureLoader.load(
                    textureToLoad,
                    (texture) => {
                        console.log(`✅ Texture loaded for ${objConfig.type}`);
                        texture.anisotropy = 16;
                        material.map = texture;
                        material.needsUpdate = true;
                    },
                    undefined,
                    (error) => {
                        console.error(`❌ Error loading texture for ${objConfig.type}:`, error);
                        // Keep procedural texture if loading fails
                    }
                );
            }
            
            return material;
        };
        
        if (objConfig.type === 'tree' || objConfig.type === 'character' || objConfig.type === 'building') {
            // Create more detailed objects
            if (objConfig.type === 'tree') {
                const group = new THREE.Group();
                
                // Trunk with better geometry
                const trunkGeometry = new THREE.CylinderGeometry(0.2, 0.25, 2, 8);
                const trunkMaterial = createMaterial('#8B4513');
                const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
                trunk.position.y = 1;
                trunk.castShadow = true;
                group.add(trunk);
                
                // Leaves with multiple layers for realism
                for (let i = 0; i < 3; i++) {
                    const leavesGeometry = new THREE.ConeGeometry(0.8 - i * 0.2, 1.5, 8);
                    const leavesMaterial = createMaterial(objConfig.color || '#228B22');
                    const leaves = new THREE.Mesh(leavesGeometry, leavesMaterial);
                    leaves.position.y = 2 + i * 0.5;
                    leaves.castShadow = true;
                    group.add(leaves);
                }
                
                group.position.set(...objConfig.position);
                if (objConfig.animated) {
                    group.userData.animated = true;
                    group.userData.animationSpeed = 0.01;
                }
                this.scene.add(group);
                this.objects.push(group);
                return;
            } else if (objConfig.type === 'character') {
                // Create a simple character
                const group = new THREE.Group();
                const bodyGeometry = new THREE.CylinderGeometry(0.4, 0.4, 1, 8);
                const bodyMaterial = createMaterial(objConfig.color || '#4a90e2');
                const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
                body.position.y = 0.5;
                body.castShadow = true;
                group.add(body);
                
                const headGeometry = new THREE.SphereGeometry(0.3, 16, 16);
                const headMaterial = createMaterial('#ffdbac');
                const head = new THREE.Mesh(headGeometry, headMaterial);
                head.position.y = 1.3;
                head.castShadow = true;
                group.add(head);
                
                group.position.set(...objConfig.position);
                this.scene.add(group);
                this.objects.push(group);
                return;
            } else if (objConfig.type === 'building') {
                // Create a building structure
                const group = new THREE.Group();
                const baseGeometry = new THREE.BoxGeometry(size[0] || 2, size[1] || 3, size[2] || 2);
                const baseMaterial = createMaterial(objConfig.color || '#808080');
                const base = new THREE.Mesh(baseGeometry, baseMaterial);
                base.position.y = (size[1] || 3) / 2;
                base.castShadow = true;
                base.receiveShadow = true;
                group.add(base);
                
                // Add a roof
                const roofGeometry = new THREE.ConeGeometry(size[0] * 0.7 || 1.4, 1, 4);
                const roofMaterial = createMaterial('#8B0000');
                const roof = new THREE.Mesh(roofGeometry, roofMaterial);
                roof.position.y = (size[1] || 3) + 0.5;
                roof.rotation.y = Math.PI / 4;
                roof.castShadow = true;
                group.add(roof);
                
                group.position.set(...objConfig.position);
                this.scene.add(group);
                this.objects.push(group);
                return;
            }
        }
        
        // Standard geometric shapes with much more detail
        if (objConfig.type === 'cube' || objConfig.type === 'box') {
            geometry = new THREE.BoxGeometry(size[0], size[1], size[2], 8, 8, 8); // Much more segments
        } else if (objConfig.type === 'sphere' || objConfig.type === 'ball') {
            geometry = new THREE.SphereGeometry(size[0] / 2, 64, 64); // Higher detail
        } else if (objConfig.type === 'wall' || objConfig.type === 'obstacle') {
            geometry = new THREE.BoxGeometry(size[0] || 2, size[1] || 2, size[2] || 0.5, 8, 8, 2);
        } else if (objConfig.type === 'platform') {
            geometry = new THREE.BoxGeometry(size[0] || 3, size[1] || 0.5, size[2] || 3, 16, 2, 16);
        } else if (objConfig.type === 'cylinder') {
            geometry = new THREE.CylinderGeometry(size[0] / 2, size[0] / 2, size[1], 64);
        } else if (objConfig.type === 'cone') {
            geometry = new THREE.ConeGeometry(size[0] / 2, size[1], 64);
        } else if (objConfig.type === 'torus') {
            geometry = new THREE.TorusGeometry(size[0] / 2, size[1] / 4, 32, 64);
        } else if (objConfig.type === 'octahedron') {
            geometry = new THREE.OctahedronGeometry(size[0] / 2, 2);
        } else if (objConfig.type === 'tetrahedron') {
            geometry = new THREE.TetrahedronGeometry(size[0] / 2, 2);
        } else if (objConfig.type === 'dodecahedron') {
            geometry = new THREE.DodecahedronGeometry(size[0] / 2, 1);
        } else if (objConfig.type === 'icosahedron') {
            geometry = new THREE.IcosahedronGeometry(size[0] / 2, 2);
        } else {
            geometry = new THREE.BoxGeometry(size[0], size[1], size[2], 8, 8, 8);
        }

        // Choose pattern type based on object type
        let patternType = 'noise';
        if (objConfig.type === 'wall' || objConfig.type === 'building') patternType = 'brick';
        else if (objConfig.type === 'platform') patternType = 'grid';
        else if (objConfig.type === 'sphere' || objConfig.type === 'ball') patternType = 'dots';
        
        material = createMaterial(objConfig.color, objConfig.texture, patternType);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(...objConfig.position);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        
        // Add slight random rotation for visual interest
        if (!objConfig.animated) {
            mesh.rotation.y = Math.random() * Math.PI * 2;
        }
        
        if (objConfig.animated) {
            mesh.userData.animated = true;
            mesh.userData.animationSpeed = 0.02;
            mesh.userData.bob = true;
            mesh.userData.baseY = objConfig.position[1];
        }
        
        this.scene.add(mesh);
        this.objects.push(mesh);
    }

    createEnemy(enemyConfig) {
        const graphicsStyle = this.config.graphicsStyle || 'realistic';
        
        let geometry, material;
        if (graphicsStyle === 'realistic' || graphicsStyle === 'stylized') {
            // More detailed enemy
            geometry = new THREE.CylinderGeometry(0.4, 0.4, 0.8, 8);
            material = new THREE.MeshStandardMaterial({ 
                color: enemyConfig.color || '#ff0000',
                roughness: 0.7,
                metalness: 0.1
            });
        } else {
            geometry = new THREE.BoxGeometry(1, 1, 1);
            material = new THREE.MeshStandardMaterial({ 
                color: enemyConfig.color || '#ff0000',
                roughness: 0.5
            });
        }
        
        const enemy = new THREE.Mesh(geometry, material);
        enemy.position.set(...enemyConfig.position);
        enemy.castShadow = true;
        enemy.userData = {
            speed: enemyConfig.speed || 2,
            health: enemyConfig.health || 1,
            direction: Math.random() * Math.PI * 2,
            baseY: enemyConfig.position[1],
            animated: true
        };
        this.scene.add(enemy);
        this.enemies.push(enemy);
    }

    createCollectible(collectibleConfig) {
        const geometry = new THREE.SphereGeometry(0.3, 16, 16);
        const material = new THREE.MeshStandardMaterial({ 
            color: collectibleConfig.color || '#FFD700',
            emissive: collectibleConfig.color || '#FFD700',
            emissiveIntensity: 0.5
        });
        const collectible = new THREE.Mesh(geometry, material);
        collectible.position.set(...collectibleConfig.position);
        collectible.userData = {
            value: collectibleConfig.value || 10,
            rotationSpeed: 0.02
        };
        this.scene.add(collectible);
        this.collectibles.push(collectible);
    }

    createGoal(goalConfig) {
        let geometry;
        let material;
        
        if (goalConfig.type === 'portal') {
            // Create a portal effect with a ring
            const ringGeometry = new THREE.TorusGeometry(1, 0.2, 16, 32);
            material = new THREE.MeshStandardMaterial({ 
                color: goalConfig.color || '#00ff00',
                emissive: goalConfig.color || '#00ff00',
                emissiveIntensity: 0.8
            });
            this.goal = new THREE.Mesh(ringGeometry, material);
            this.goal.rotation.x = Math.PI / 2;
        } else if (goalConfig.type === 'target') {
            geometry = new THREE.SphereGeometry(1, 16, 16);
            material = new THREE.MeshStandardMaterial({ 
                color: goalConfig.color || '#00ff00',
                emissive: goalConfig.color || '#00ff00',
                emissiveIntensity: 0.5
            });
            this.goal = new THREE.Mesh(geometry, material);
        } else {
            // Default flag/pole
            const poleGeometry = new THREE.CylinderGeometry(0.1, 0.1, 3);
            const flagGeometry = new THREE.PlaneGeometry(1.5, 1);
            const poleMaterial = new THREE.MeshStandardMaterial({ color: '#8B4513' });
            const flagMaterial = new THREE.MeshStandardMaterial({ color: goalConfig.color || '#00ff00' });
            
            const pole = new THREE.Mesh(poleGeometry, poleMaterial);
            pole.position.y = 1.5;
            const flag = new THREE.Mesh(flagGeometry, flagMaterial);
            flag.position.set(0.75, 2, 0);
            
            this.goal = new THREE.Group();
            this.goal.add(pole);
            this.goal.add(flag);
        }
        
        this.goal.position.set(...goalConfig.position);
        if (this.goal.castShadow !== undefined) {
            this.goal.castShadow = true;
        }
        this.scene.add(this.goal);
    }

    setupControls() {
        // Keyboard controls - use window to ensure events are captured
        window.addEventListener('keydown', (e) => {
            this.keys[e.code] = true;
            if (e.code === 'Space') {
                e.preventDefault();
                this.jump();
            }
        });

        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
        });

        // Shooting controls for shooter games
        if (this.config.type === 'shooter') {
            window.addEventListener('mousedown', (e) => {
                if (e.button === 0) { // Left mouse button
                    this.shoot();
                }
            });
        }

        // Ensure canvas can receive focus
        this.renderer.domElement.setAttribute('tabindex', '0');
        this.renderer.domElement.style.outline = 'none';

        // Mouse controls for camera
        let isPointerLocked = false;
        this.renderer.domElement.addEventListener('click', () => {
            this.renderer.domElement.requestPointerLock();
        });

        document.addEventListener('pointerlockchange', () => {
            isPointerLocked = document.pointerLockElement === this.renderer.domElement;
        });

        document.addEventListener('mousemove', (e) => {
            if (isPointerLocked) {
                this.mouse.x += e.movementX * 0.002;
                this.mouse.y += e.movementY * 0.002;
                this.mouse.y = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.mouse.y));
            }
        });
    }

    jump() {
        if (this.canJump && this.player.position.y <= 1.1) {
            this.velocity.y = this.config.player.jumpHeight || 8;
            this.canJump = false;
        }
    }

    shoot() {
        const now = Date.now();
        const fireRate = 100; // milliseconds between shots
        
        if (now - this.lastShotTime < fireRate || this.ammo <= 0) {
            return;
        }

        this.lastShotTime = now;
        this.ammo--;

        // Create bullet
        const bulletGeometry = new THREE.SphereGeometry(0.1, 8, 8);
        const bulletMaterial = new THREE.MeshStandardMaterial({ 
            color: '#ffff00',
            emissive: '#ffff00',
            emissiveIntensity: 1
        });
        const bullet = new THREE.Mesh(bulletGeometry, bulletMaterial);
        
        // Position bullet at player position, slightly forward
        bullet.position.copy(this.player.position);
        bullet.position.y += 1; // Eye level
        
        // Get shooting direction from camera
        const direction = new THREE.Vector3();
        this.camera.getWorldDirection(direction);
        bullet.userData.velocity = direction.multiplyScalar(50); // Bullet speed
        bullet.userData.lifetime = 2000; // 2 seconds
        bullet.userData.createdAt = now;
        
        bullet.castShadow = true;
        this.scene.add(bullet);
        this.bullets.push(bullet);
        
        // Update ammo display
        this.updateUI();
    }

    updateBullets(delta) {
        const now = Date.now();
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const bullet = this.bullets[i];
            
            // Move bullet
            bullet.position.add(bullet.userData.velocity.clone().multiplyScalar(delta));
            
            // Check lifetime
            if (now - bullet.userData.createdAt > bullet.userData.lifetime) {
                this.scene.remove(bullet);
                this.bullets.splice(i, 1);
                continue;
            }
            
            // Check collision with enemies
            for (let j = this.enemies.length - 1; j >= 0; j--) {
                const enemy = this.enemies[j];
                const distance = bullet.position.distanceTo(enemy.position);
                if (distance < 1) {
                    // Hit enemy
                    enemy.userData.health = (enemy.userData.health || 1) - 1;
                    this.scene.remove(bullet);
                    this.bullets.splice(i, 1);
                    
                    if (enemy.userData.health <= 0) {
                        // Enemy killed
                        this.scene.remove(enemy);
                        this.enemies.splice(j, 1);
                        this.kills++;
                        this.score += 100;
                        this.updateUI();
                    }
                    break;
                }
            }
        }
    }

    updateUI() {
        const scoreEl = document.getElementById('score');
        if (scoreEl) {
            scoreEl.textContent = this.score;
        }
        
        // Update ammo if shooter game
        if (this.config.type === 'shooter') {
            let ammoEl = document.getElementById('ammo');
            if (!ammoEl) {
                const gameInfo = document.getElementById('game-info');
                if (gameInfo) {
                    ammoEl = document.createElement('p');
                    ammoEl.id = 'ammo';
                    gameInfo.appendChild(ammoEl);
                }
            }
            if (ammoEl) {
                ammoEl.textContent = `Ammo: ${this.ammo} | Kills: ${this.kills}`;
            }
        }
    }

    updatePlayer(delta) {
        // Significantly increase base speed and scale by game type
        const baseSpeed = this.config.player.speed || 15; // Much faster default
        const speedMultiplier = this.config.type === 'shooter' ? 2.0 : 
                               this.config.type === 'racing' ? 2.5 : 
                               this.config.type === 'platformer' ? 1.8 : 1.5;
        const speed = baseSpeed * speedMultiplier;
        const moveVector = new THREE.Vector3();

        // Get camera's forward direction in world space
        const cameraDirection = new THREE.Vector3();
        this.camera.getWorldDirection(cameraDirection);
        cameraDirection.y = 0; // Keep on horizontal plane
        cameraDirection.normalize();

        // Calculate right vector (perpendicular to forward)
        const right = new THREE.Vector3();
        right.crossVectors(cameraDirection, new THREE.Vector3(0, 1, 0));
        right.normalize();

        // Check for movement input
        let hasInput = false;
        if (this.keys['KeyW'] || this.keys['ArrowUp']) {
            moveVector.add(cameraDirection);
            hasInput = true;
        }
        if (this.keys['KeyS'] || this.keys['ArrowDown']) {
            moveVector.sub(cameraDirection);
            hasInput = true;
        }
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) {
            moveVector.sub(right);
            hasInput = true;
        }
        if (this.keys['KeyD'] || this.keys['ArrowRight']) {
            moveVector.add(right);
            hasInput = true;
        }

        // Apply movement
        if (hasInput && moveVector.length() > 0) {
            moveVector.normalize();
            moveVector.multiplyScalar(speed * delta);
            this.velocity.x = moveVector.x;
            this.velocity.z = moveVector.z;
        } else {
            // Apply friction when no input
            this.velocity.x *= 0.9;
            this.velocity.z *= 0.9;
        }

        // Apply gravity
        this.velocity.y -= (this.config.environment.gravity || 9.8) * delta;

        // Update position
        this.player.position.add(this.velocity.clone().multiplyScalar(delta));

        // Ground collision - ensure player stays on ground
        // For groups, account for the body offset; for meshes, use the mesh center
        let groundLevel;
        if (this.player instanceof THREE.Group || this.player.userData?.isGroup) {
            // Group with body center at y=0.4 in group space, so ground level is 0.4
            groundLevel = 0.4;
        } else {
            // Box mesh with center at y=1, so ground level is 1
            groundLevel = 1;
        }
        
        if (this.player.position.y <= groundLevel) {
            this.player.position.y = groundLevel;
            this.velocity.y = 0;
            this.canJump = true;
        }
        
        // Prevent player from going below ground
        if (this.player.position.y < groundLevel) {
            this.player.position.y = groundLevel;
            this.velocity.y = 0;
        }

        // Update camera to follow player
        const cameraOffset = new THREE.Vector3(0, 5, 10);
        cameraOffset.applyEuler(new THREE.Euler(this.mouse.y, this.mouse.x, 0));
        this.camera.position.copy(this.player.position).add(cameraOffset);
        this.camera.lookAt(this.player.position);
    }

    updateEnemies(delta) {
        this.enemies.forEach(enemy => {
            // Simple AI: move in a pattern
            enemy.userData.direction += 0.01;
            enemy.position.x += Math.cos(enemy.userData.direction) * enemy.userData.speed * delta;
            enemy.position.z += Math.sin(enemy.userData.direction) * enemy.userData.speed * delta;
            enemy.rotation.y += 0.05;
            
            // Animate enemies if they have animation data
            if (enemy.userData.animated) {
                enemy.rotation.y += delta * (enemy.userData.animationSpeed || 0.05);
                enemy.position.y = enemy.userData.baseY + Math.sin(Date.now() * 0.003) * 0.2;
            }

            // Check collision with player
            const distance = this.player.position.distanceTo(enemy.position);
            if (distance < 1.5) {
                    // Reset player position on collision
                    if (this.player instanceof THREE.Group || this.player.userData?.isGroup) {
                        this.player.position.set(0, 0.4, 0);
                    } else {
                        this.player.position.set(0, 1, 0);
                    }
                this.velocity.set(0, 0, 0);
            }
        });
    }
    
    updateAnimatedObjects(delta) {
        this.objects.forEach(obj => {
            if (obj.userData.animated) {
                if (obj.rotation) {
                    obj.rotation.y += delta * (obj.userData.animationSpeed || 0.02);
                }
                if (obj.userData.bob) {
                    obj.position.y = obj.userData.baseY + Math.sin(Date.now() * 0.003) * 0.1;
                }
            }
        });
    }

    updateCollectibles(delta) {
        this.collectibles.forEach((collectible, index) => {
            collectible.rotation.y += collectible.userData.rotationSpeed || 0.02;
            collectible.position.y = collectible.position.y + Math.sin(Date.now() * 0.003 + index) * 0.01;

            // Check collision with player
            const distance = this.player.position.distanceTo(collectible.position);
            if (distance < 1) {
                this.score += collectible.userData.value || 10;
                document.getElementById('score').textContent = this.score;
                this.scene.remove(collectible);
                this.collectibles.splice(index, 1);
            }
        });
    }

    checkGoal() {
        const mechanics = this.config.mechanics || {};
        const winCondition = mechanics.winCondition || 'reach_goal';
        
        if (winCondition === 'kill_all_enemies') {
            if (this.enemies.length === 0) {
                alert(`🎉 Victory! All enemies eliminated! Final Score: ${this.score} | Kills: ${this.kills}`);
                this.reset();
            }
        } else if (winCondition === 'collect_items') {
            if (this.collectibles.length === 0) {
                alert(`🎉 Congratulations! All items collected! Final Score: ${this.score}`);
                this.reset();
            }
        } else if (winCondition === 'reach_goal') {
            if (this.goal) {
                const distance = this.player.position.distanceTo(this.goal.position);
                if (distance < 2) {
                    alert(`🎉 Congratulations! You reached the goal! Final Score: ${this.score}`);
                    this.reset();
                }
            }
        }
    }

    animate() {
        this.animationId = requestAnimationFrame(() => this.animate());
        const delta = this.clock.getDelta();

        this.updatePlayer(delta);
        this.updateEnemies(delta);
        this.updateCollectibles(delta);
        this.updateAnimatedObjects(delta);
        
        // Update bullets for shooter games
        if (this.config.type === 'shooter') {
            this.updateBullets(delta);
        }
        
        this.checkGoal();

        // Use post-processing if available, otherwise regular render
        if (this.composer) {
            this.composer.render();
        } else {
            // Use post-processing if available, otherwise regular render
            if (this.composer) {
                this.composer.render();
            } else {
                this.renderer.render(this.scene, this.camera);
            }
        }
    }

    reset() {
        // Reset player position based on type
        if (this.player instanceof THREE.Group || this.player.userData?.isGroup) {
            this.player.position.set(0, 0.4, 0);
        } else {
            this.player.position.set(0, 1, 0);
        }
        this.velocity.set(0, 0, 0);
        this.score = 0;
        this.kills = 0;
        this.ammo = 30;
        this.lastShotTime = 0;
        
        // Remove all bullets
        this.bullets.forEach(bullet => this.scene.remove(bullet));
        this.bullets = [];
        
        const scoreEl = document.getElementById('score');
        if (scoreEl) scoreEl.textContent = '0';
        this.updateUI();
        this.mouse.x = 0;
        this.mouse.y = 0;
    }

    dispose() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
        if (this.renderer) {
            this.renderer.dispose();
        }
        window.removeEventListener('resize', this.onWindowResize);
    }

    setupPostProcessing() {
        try {
            // Create post-processing composer
            this.composer = new EffectComposer(this.renderer);
            
            // Add render pass
            const renderPass = new RenderPass(this.scene, this.camera);
            this.composer.addPass(renderPass);
            
            // Add bloom effect for glowing materials
            const bloomPass = new UnrealBloomPass(
                new THREE.Vector2(this.renderer.domElement.width, this.renderer.domElement.height),
                1.5, // strength
                0.4, // radius
                0.85 // threshold
            );
            this.composer.addPass(bloomPass);
            
            // Add tone mapping and output
            const outputPass = new OutputPass();
            this.composer.addPass(outputPass);
            
            console.log('✅ Post-processing enabled');
        } catch (error) {
            console.warn('⚠️ Post-processing not available, using standard rendering:', error);
            this.composer = null;
        }
    }

    onWindowResize() {
        const container = document.getElementById('game-container');
        if (this.camera && this.renderer && container) {
            this.camera.aspect = container.clientWidth / container.clientHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(container.clientWidth, container.clientHeight);
            
            // Update post-processing composer size
            if (this.composer) {
                this.composer.setSize(container.clientWidth, container.clientHeight);
            }
        }
    }
}

