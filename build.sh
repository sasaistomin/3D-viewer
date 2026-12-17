#!/bin/bash
# Сборка: npm install && npm run build
set -e
cd "$(dirname "$0")"
N=node_modules; L=site/lib; O=site/lib-offline
mkdir -p $L $O
npx esbuild src/main.js --bundle --minify --format=iife --target=es2022 --charset=utf8 --legal-comments=eof --outfile=site/app.js --log-level=warning '--define:import.meta.url="https://x.invalid/"'
cp $N/libarchive.js/dist/libarchive.wasm $L/
node -e 'const f=require("fs");f.writeFileSync("node_modules/.lw.js",f.readFileSync("node_modules/libarchive.js/dist/worker-bundle.js","utf8").replace("new URL(\"libarchive.wasm\",import.meta.url).href","\"__WASM__\"").replaceAll("import.meta.url","\"http://x/\""))'
npx esbuild $N/.lw.js --format=iife --minify --outfile=$L/libarchive-worker.js --allow-overwrite --log-level=warning --platform=browser
cp $N/occt-import-js/dist/occt-import-js.{js,wasm} $N/assimpjs/dist/assimpjs.{js,wasm} $N/web-ifc/web-ifc.wasm $N/rhino3dm/rhino3dm.{js,wasm} $L/
npx esbuild $N/web-ifc/web-ifc-api-iife.js --minify --outfile=$L/web-ifc-api-iife.js --allow-overwrite --log-level=error
J=$N/three/examples/jsm/libs
cp $J/draco/gltf/draco_{decoder.wasm,wasm_wrapper.js,decoder.js} $J/basis/basis_transcoder.* $L/
# Копии декодеров для открытия index.html двойным щелчком
node -e 'const f=require("fs");for(const n of f.readdirSync("site/lib"))f.writeFileSync("site/lib-offline/"+n+".js",`(window.LIB||={})["${n}"]="${f.readFileSync("site/lib/"+n).toString("base64")}"`)'
