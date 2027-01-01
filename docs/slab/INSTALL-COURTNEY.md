# Install SLAB Studio on your MacBook

This is for a Mac with Apple silicon. You do not need to be a developer.

## 1. Get the app

When a `.dmg` or `.zip` is ready, open it and drag **SLAB Studio** to Applications. The first time, macOS may say the app is from an unidentified developer. Right-click the app, choose Open, then Open again.

If you only have the project folder, ask for the zip of the Mac app. The folder itself is the workshop, not the everyday app.

## 2. First open

1. Open SLAB Studio.
2. Follow the setup screens. Leave the suggested folders unless you have a reason to change them.
3. Let it download the models. That is about 10 GB and can take a while. Keep the Mac plugged in.
4. When the desk opens, you should see **SLAB Studio** in candy purple with gold trim.

On a 16 GB M1 the app uses the smaller 4-bit language model and writes the song in stages so memory stays safer.

## 3. Make a song

1. Write a description, and lyrics if you want singing.
2. Press Generate.
3. Wait. The first song after opening takes longer because the models load.

## 4. Stems, mixer, Logic

1. Separate the song. The default splitter is HTDemucs 6-stem. That one is fine for commercial use.
2. DeFormer is marked non-commercial. Use it only if that license is OK for you.
3. Open **Stem mixer** and choose the song, or use **Import song** and then **Separate HTDemucs 6s**.
4. Press Play. The stems start together. Pause, seek, and loop keep them lined up.
5. Each stem has a fader, a wheel for left-right, mute, solo, and an effect. Pick a stem to move the effect controls. You should hear the effect.
6. Chop uses the song tempo. The grid sets the slice: 1/4, 1/8, 1/16, or 1/32.
7. **Drop point** writes an automation point for volume, pan, or the effect at the current time.
8. The master strip shows peak, RMS, and loudness. If CLIP lights, the sum went over. **Reset clip** clears the light.
9. **Export for Logic** writes dry and processed WAV files at 24-bit, 48 kHz, plus the master mix if that box is checked, and MIDI when the song has notes. Drag those into Logic. They start together at bar 1. The file names include tempo and key when those are known.
10. Open **Humanizer** to loosen one stem. The stem name suggests a preset. You can pick another, including vocal, horn, keys, and Generic / Other. **A** is dry, **B** is humanized. Dry/wet and Bypass stay on every preset. **Audio to MIDI** fills the piano roll. You can edit the notes and export a `.mid` file. Saved presets stay on this Mac. The dry Logic files do not include the Humanizer. The processed files do.

The app's own library still stores stems in a smaller compressed format. The Logic export is the full WAV copy.

## 5. Your private songs

**Reference library** copies a song onto this Mac only, in Application Support. Those files are not uploaded. Mark a song Owned only if you own it. SLAB Studio does not train a custom model in this version.

## 6. If something fails

- Quit SLAB Studio fully, then open it again.
- Check that the Mac still has free disk space.
- Read [KNOWN-ISSUES.md](KNOWN-ISSUES.md).

## Full-length instrumentals and arrangement markers

In Compose, open **Generation settings → Output → Target length**. Choose a quick length (30 seconds through 10 minutes, depending on the active model), or type your own number of seconds. Leave Lyrics empty for an instrumental. Long songs take longer to generate locally; test with a shorter song first on 16 GB Macs. Flash supports a requested length up to 600 seconds.

Open the finished song in **Editor**. Move the playhead to any point and use **Arrangement** above the timeline to add Intro, Verse, Hook, Bridge, Breakdown, Outro or a custom section. These are global project markers even when a clip is selected. They save with the project, can be dragged, and can be renamed or removed using the existing marker menu. They do not modify the audio.

For a starting point, choose the 32- or 64-bar 4/4 layout, then enter the beat's BPM. The preset marks sections from the beginning of the project using a bar grid (it does not analyze where an actual hook begins), preserves existing markers, and refuses to add sections beyond the existing project length. At 68 BPM a 64-bar beat lasts about 3:46, so generate at least 226 seconds. Move or rename the suggested marks to match the recording.
