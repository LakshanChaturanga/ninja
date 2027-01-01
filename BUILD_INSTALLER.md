# Building the Windows installer

## Automatic (GitHub Actions)
1. Push this repo to GitHub (keep `.github/workflows/build-installer.yml`).
2. Go to the **Actions** tab and open **Build Windows Installer**.
3. Download `kage-pursuit-installer` from the run's Artifacts. It contains a `Kage Pursuit Setup x.y.z.exe`.
4. To publish a release with the installer attached, create and push a version tag:
   ```
   git tag v1.0.0
   git push origin v1.0.0
   ```

## Local
```
npm install
npm run dist:win
```
The installer is written to `release/`.

## Notes
- Run `npm install` once and commit the generated `package-lock.json` so CI builds are reproducible.
- The installer is unsigned, so Windows SmartScreen may warn on first run ("More info" → "Run anyway").
