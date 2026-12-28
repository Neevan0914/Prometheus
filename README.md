# Prometheus

Control a virtual 3D world with your bare hand and an ordinary webcam. Prometheus runs in the browser and uses MediaPipe's pretrained hand model to follow 21 points on your hand.

![A metal hand above a blueprint scene while a dropped mug splashes coffee](public/preview.jpg)

**[Try it in your browser](https://neevan0914.github.io/Prometheus/)**

## Controls

- **Pinch** an object to pick it up. Move and turn your hand to carry it, and open your fingers to drop or throw it.
- **Point** so the line from your finger crosses a sign, and hold for a moment to press it. The signs switch gravity, refill the coffee and put everything back.
- **Tip, shake or drop** the mug to spill the coffee.
- Move your hand towards the webcam to reach deeper into the scene.

Open the link in Chrome, choose **Start camera** and hold up one hand. There is nothing to install. **Settings** adjusts sensitivity, smoothing and mirroring, and explains a low frame rate.

## How it works

1. `src/tracking` reads the webcam and runs the hand model on each frame.
2. `src/hand` smooths the 21 points and recognizes pinch, point, open and closed hand.
3. `src/scene` moves the virtual hand in a Three.js scene and handles grabbing, throwing, signs and coffee.
4. `src/components` holds the React interface around the scene.

## Develop it

You need [Node.js](https://nodejs.org) 22.12 or newer and a webcam.

```sh
npm install
npm run dev
```

`npm test` runs the tests. `npm run build` checks the types and writes the finished site to `dist`. GitHub publishes the site after every push to the default branch.

## Privacy

Video is processed on your computer and never uploaded. MediaPipe also sends usage metrics to Google by default. The content security policy in `index.html` only allows requests to the app's own site, which blocks them. You may see a blocked request to `odml.pa.googleapis.com` in the browser console.

## Credits

The hand model in `public/models` is Google's [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker), used under the Apache 2.0 license. The interface uses the [B612](https://b612-font.com) typeface under the SIL Open Font License.
