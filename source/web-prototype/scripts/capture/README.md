# Optical capture data

The animation samples in `app/fitness/capture/optitrack.json` are adapted from [A Synchronized Dual-System Marker-based and Markerless Motion Capture Dataset for Gait and Fundamental Fitness Activities](https://doi.org/10.5281/zenodo.18399031), Capital University of Physical Education and Sports, version 2 (26 January 2026), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit refers to the source recordings only. The original authors have not evaluated or endorsed this product.

The source is the marker-based OptiTrack archive `02_marker_based_data.zip` at 120 Hz. Frame offsets are zero-based and relative to the first numeric row. The rightmost sample helps close each loop.

| ID | TRC path inside 02_marker-based_data | Frame offsets |
| --- | --- | --- |
| 249 | 12/Walk_5km.trc | 120–247 |
| 274 | 1/Squat.trc | 84–398 |
| 283 | 1/HighKnees.trc | 87–168 |
| 454 | 1/Squat.trc | 481–798 |
| 539 | 10/Walk_2km.trc | 128–294 |

The two bodyweight squat variants use different repetitions. No loaded squats, reverse lunges or rope exercises are labeled as direct captures of these trials.

Processing converts lab coordinates to a local body frame, estimates segment directions and sagittal trunk pitch from surface markers, smooths and downsamples the tracks to approximately 60 Hz, and corrects seam drift. Runtime retargeting adapts the data to the app skeleton, estimates ground height and locks both feet in the squat by solving the leg triangles. Trunk yaw, head compensation and the in-place presentation are model constraints. These are illustrative animations and are unsuitable for quantitative biomechanics.

From `source/web-prototype` run `node scripts/capture/import.mjs` with Node.js 24 to regenerate the samples from the open archive. Only the four required source entries are requested using HTTP byte ranges. The importer checks each entry's checksum. Run `node scripts/capture/test.mjs` to validate loop closure, ground clearance, segment lengths, continuity and squat support.

## Single-camera recordings

The **Захват по видео** filter (#videopose) is separate from the five OptiTrack clips. Each entry in app/fitness/capture/video.json contains a URL, attribution, source time window, detected landmark coverage, filtered coordinates and a phase map. The CSV coverage.csv lists every catalogue ID. Only landmarks are bundled. The original recordings and intermediate files stay in the ignored .motion-work directory.

### Attribution and changes

- [wger](https://wger.de/api/v2/video/) videos by Goulart and Wikimedia Commons videos by Taco fleur. Their derived pose data is distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Exercise video by [Your Move](https://ymove.app). See the [free video terms](https://ymove.app/free-exercise-videos).
- [PushUpBench](https://huggingface.co/datasets/anonymousatom/pushupbench), anonymousatom, dataset marked [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Check rights to underlying third-party footage before any redistribution.
- DVIDS public domain demonstrations include work credited to CPT Matthew Holfinger, MAJ Joshua Pena and Sgt David Delgadillo. No endorsement is implied.

Source links and titles per recording appear in sources.json and video.json. The processing steps include temporal trimming, MediaPipe landmark estimation, outlier filtering, loop closure, retargeting and time alignment. The fitted player uses the recorded phase and bend direction while the procedural rig supplies endpoints, equipment and contacts. The uncorrected view still includes temporal smoothing and bone-length normalization. Single-camera depth and occluded landmarks are estimates. Automated geometry checks do not establish correct exercise technique.

### Split screens and partial views

The optional view field selects one camera in a composite recording (top, bottom, left, right or center). The upperOnly flag selects the eight shoulder, elbow, wrist and hip landmarks for clips with cropped legs. It requires visible wrists, elbows and shoulders on both sides. Only the arm angles contribute to phase alignment and joint corrections in this mode. The UI labels these recordings separately and hides uncorrected playback. The coverage percentage counts usable frames in the selected interval, not motion accuracy.

### Rebuilding locally

Run from source/web-prototype with project dependencies and Playwright Chromium (Edge on Windows). Create JSON arrays using the fields in sources.json, adding a file field containing the local path to each authorized video. The optional start field is in seconds. Run node scripts/capture/video.mjs with each manifest path as an argument, then node scripts/capture/compile.mjs with **all** manifests to rebuild the complete library. The compiler replaces the generated library and reports. This workspace used the following manifests under .motion-work in order.

ym.json, gitvid.json, videos.json, wger.json, end.json, long.json, late.json, final.json, w2.json, d2.json, d3.json, views.json, d4.json, again.json, alt.json, upper.json

Run node scripts/motion-audit.mjs and node --test tests/athlete.test.mjs before publishing. Review source matches and contact points visually. A recording may be rejected even if its title matches.

### Reviewed expansion

The 20 additions use 19 DVIDS public domain videos and [Kettlebell Full Snatch](https://commons.wikimedia.org/wiki/File:Kettlebell_Full_Snatch.webm) by Taco fleur, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Derived data for this clip retains the same license. Landmark extraction, filtering, loop closure and phase alignment modify the original motion. For each eye-reviewed selection, see coverage.csv for credit, time interval and actual source URL. Detection coverage only measures landmark availability. The fitted output uses the rig's hand and ankle targets.

For the next batch, prepare a local JSON manifest with file paths and unique IDs as above. Run the following commands from source/web-prototype. Use only the reviewed camera windows for the last command.

    node scripts/capture/video.mjs .motion-work/candidates.json
    node scripts/capture/compile.mjs --preview .motion-work/candidates.json
    node scripts/capture/compile.mjs --append .motion-work/approved.json

Preview writes .motion-work/preview.json. Inspect the original video at startMs through startMs + duration for the correct variant, subject, motion and equipment. Append preserves earlier clips and rejects existing IDs and duplicate source URLs. Running without a flag still rebuilds the library, so include all manifests in that case. The original manifest list above predates the expansion. For the complete source list use sources.json with the corresponding local file paths restored.

### Studio expansion

The next 17 entries use DVIDS public domain footage. Authors include CPT Matthew Holfinger, CPO Zachary Anderson and Derika Upshaw. Per-clip credits, URLs and timestamps are listed in coverage.csv. The local manifest for this batch is .motion-work/nextApproved.json. No DVIDS endorsement is implied.

These are movement references. They do not measure the forces applied to the equipment. The arm-circle sample (254) shows the wide portion of the warm-up. The TRX knee tuck (497) uses forearm support. Jump drills (584, 585, 595, 596) use a low hurdle as the marker. The ladder drill (690) alternates a wide stance and single-leg lifts. The single-leg RDL reference (606) is titled Single Leg Balance on DVIDS and shows a hip hinge with the trailing leg extended. Its selected cycle starts 24.3 seconds into the source. The fitted model retains its own equipment, contacts and joint paths.

A candidate with good landmark coverage may still be an introduction, dismount, partial stroke or different variation. The compiler now rejects clips lacking key joint excursions for rowing, hanging leg raises, atomic push-ups and single-leg hinges. It checks hand position during hanging exercises. Always inspect source frames again after changing selected windows.
