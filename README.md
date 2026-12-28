# Prometheus

Control a virtual 3D world with your bare hand and an ordinary webcam. Prometheus runs in the browser and uses MediaPipe's pretrained hand model to follow 21 points on your hand.

**Status:** hand tracking, gestures (pinch, point, open and closed hand) and the virtual hand work. Objects to grab and buttons to press come next.

## Try it

Open <https://neevan0914.github.io/Prometheus/> in Chrome, choose **Start camera** and hold up one hand. There is nothing to install. GitHub rebuilds the site after every push to the default branch.

## Develop it

You need [Node.js](https://nodejs.org) 22.12 or newer and a webcam.

```sh
npm install
npm run dev
```

`npm test` runs the gesture and smoothing tests. `npm run build` checks the types and writes the finished site to `dist`.

## Privacy

Video is processed on your computer and never uploaded. MediaPipe also sends usage metrics to Google by default. The content security policy in `index.html` only allows requests to the app's own site, which blocks them. You may see a blocked request to `odml.pa.googleapis.com` in the browser console.

## Credits

The hand model in `public/models` is Google's [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker), used under the Apache 2.0 license.
