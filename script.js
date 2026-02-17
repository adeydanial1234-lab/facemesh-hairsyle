const videoElement = document.getElementsByClassName('input_video')[0];
const canvasElement = document.getElementsByClassName('output_canvas')[0];
const canvasCtx = canvasElement.getContext('2d');
const loadingElement = document.getElementById('loading');
const statusText = document.getElementById('status-text');
const statusDot = document.querySelector('.status-dot');
const faceShapeResult = document.getElementById('face-shape-result');
const recommendationsList = document.getElementById('hair-recommendations-list');

// Data recommendations
const recommendations = {
    'Oval': [
        "Sesuai dengan hampir semua gaya!",
        "Pompadour klasik",
        "Undercut dengan tekstur",
        "Buzz cut",
        "Quiff"
    ],
    'Round (Bulat)': [
        "Fokus tambah ketinggian, bukan lebar.",
        "Undercut tinggi",
        "Faux hawk",
        "Pompadour tinggi",
        "Elakkan fringe lurus"
    ],
    'Square (Segi Empat)': [
        "Gaya yang melembutkan sudut rahang.",
        "Crew cut",
        "Side part klasik",
        "Messy textured crop",
        "Undercut"
    ],
    'Oblong (Panjang)': [
        "Elakkan gaya terlalu tinggi, tambah lebar.",
        "Side part",
        "Buzz cut",
        "Fringe / Bangs",
        "Layered cut"
    ],
    'Heart (Hati)': [
        "Seimbangkan dahi luas dan dagu runcing.",
        "Fringe panjang",
        "Side part",
        "Rambut panjang separa bahu",
        "Textured quiff"
    ],
    'Diamond (Berlian)': [
        "Gunakan fringe untuk lebar dahi.",
        "Faux hawk",
        "Textured top",
        "High fade",
        "Fringe berantakan"
    ],
    'Triangle (Segi Tiga)': [
        "Besarkan bahagian atas untuk seimbang rahang.",
        "Textured quiff",
        "Crew cut",
        "Comb over tebal",
        "Mid fade"
    ]
};

// Main FaceMesh logic
function onResults(results) {
    // Hide loading once we get first results
    if (!loadingElement.classList.contains('hidden')) {
        loadingElement.classList.add('hidden');
        statusText.innerText = "Wajah Dikesan";
        statusDot.classList.add('active');
    }

    canvasCtx.save();
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    canvasCtx.drawImage(
        results.image, 0, 0, canvasElement.width, canvasElement.height);

    if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
        const landmarks = results.multiFaceLandmarks[0];

        // Draw mesh
        drawConnectors(canvasCtx, landmarks, FACEMESH_TESSELATION,
            { color: '#C0C0C070', lineWidth: 1 });
        drawConnectors(canvasCtx, landmarks, FACEMESH_RIGHT_EYE, { color: '#FF3030' });
        drawConnectors(canvasCtx, landmarks, FACEMESH_LEFT_EYE, { color: '#30FF30' });
        drawConnectors(canvasCtx, landmarks, FACEMESH_FACE_OVAL, { color: '#E0E0E0' });

        // Determine Face Shape
        const shape = determineFaceShape(landmarks, canvasElement.width, canvasElement.height);

        // Update UI
        updateUI(shape);

    } else {
        statusText.innerText = "Mencari Wajah...";
        statusDot.classList.remove('active');
        faceShapeResult.innerText = "--";
        recommendationsList.innerHTML = '<li>Sila pandang kamera...</li>';
    }
    canvasCtx.restore();
}

// Calculate distance between two landmarks
function getDistance(p1, p2) {
    return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
}

function determineFaceShape(landmarks) {
    // Key landmarks aliases (Face Mesh has 468 points)
    // 10: Top of forehead, 152: Chin
    // 234: Left cheekbone, 454: Right cheekbone
    // 132: Left jaw corner, 361: Right jaw corner (approx)
    // 103: Left forehead tmple, 332: Right forehead temple (approx)

    const width = 1000; // Normalize scaling
    const height = 1000;

    // Convert normalized coordinates to relative scale
    const top = { x: landmarks[10].x * width, y: landmarks[10].y * height };
    const bottom = { x: landmarks[152].x * width, y: landmarks[152].y * height };
    const leftCheek = { x: landmarks[234].x * width, y: landmarks[234].y * height };
    const rightCheek = { x: landmarks[454].x * width, y: landmarks[454].y * height };
    const leftJaw = { x: landmarks[132].x * width, y: landmarks[132].y * height };
    const rightJaw = { x: landmarks[361].x * width, y: landmarks[361].y * height };
    const leftTemple = { x: landmarks[103].x * width, y: landmarks[103].y * height };
    const rightTemple = { x: landmarks[332].x * width, y: landmarks[332].y * height };

    // Key measurements
    const faceLength = getDistance(top, bottom);
    const cheekWidth = getDistance(leftCheek, rightCheek);
    const jawWidth = getDistance(leftJaw, rightJaw);
    const foreheadWidth = getDistance(leftTemple, rightTemple);

    // Ratios
    const lengthWidthRatio = faceLength / cheekWidth; // > 1.5 usually oblong/oval

    // Logic Heuristics
    // This is a simplified classification
    let shape = "Oval";

    // Debug
    // console.log(`L: ${faceLength.toFixed(0)}, CW: ${cheekWidth.toFixed(0)}, JW: ${jawWidth.toFixed(0)}, FW: ${foreheadWidth.toFixed(0)}`);

    if (lengthWidthRatio > 1.6) {
        shape = "Oblong (Panjang)";
    } else if (jawWidth >= cheekWidth * 0.95 && foreheadWidth >= cheekWidth * 0.95) {
        shape = "Square (Segi Empat)";
    } else if (lengthWidthRatio < 1.15) {
        shape = "Round (Bulat)";
    } else if (jawWidth < cheekWidth * 0.8 && foreheadWidth > jawWidth) {
        if (cheekWidth > foreheadWidth * 1.1) {
            shape = "Diamond (Berlian)";
        } else {
            shape = "Heart (Hati)";
        }
    } else if (jawWidth > foreheadWidth) {
        shape = "Triangle (Segi Tiga)";
    } else {
        shape = "Oval";
    }

    return shape;
}

let lastShape = "";
let stabilityCounter = 0;
const STABILITY_THRESHOLD = 20; // Frames to hold shape before switching

function updateUI(currentShape) {
    // Simple debouncing/stability check
    if (currentShape !== lastShape) {
        // Only switch if we see it consistently? 
        // For now, just direct update to feel responsive, 
        // maybe add smoothing later if it flickers too much.
        // Let's implement a simple smoother.
        stabilityCounter = 0;
        lastShape = currentShape;
    } else {
        stabilityCounter++;
    }

    if (stabilityCounter > 5) { // Update after 5 stable frames
        faceShapeResult.innerText = currentShape;

        // Update recommendations
        const recs = recommendations[currentShape] || recommendations['Oval'];
        let htmlContent = "";
        recs.forEach(rec => {
            htmlContent += `<li>${rec}</li>`;
        });
        recommendationsList.innerHTML = htmlContent;
    }
}

// Initialization
const faceMesh = new FaceMesh({
    locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`;
    }
});

faceMesh.setOptions({
    maxNumFaces: 1,
    refineLandmarks: true,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5
});

faceMesh.onResults(onResults);

const camera = new Camera(videoElement, {
    onFrame: async () => {
        await faceMesh.send({ image: videoElement });
    },
    width: 640,
    height: 480
});

camera.start();

    
       