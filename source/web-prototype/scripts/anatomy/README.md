# Mannequin build

Run from source/web-prototype after installing dependencies.

    node scripts/anatomy/build.mjs

The optional generator requires Node and curl. It fetches five CC0 data files from the pinned MakeHuman commit on first use and verifies their SHA-256 digests before processing. Raw inputs are cached locally alongside the builder and ignored by Git. Normal app builds consume the committed public/anatomy/athlete.json directly. See public/anatomy/NOTICE.md for provenance.

## Coordinate system

Rest coordinates in metres have Y up, Z forward and origin at the centre of the hip joints. The L suffix denotes the model's left, positive X. A hand tail is the centre of grasp, while the elbow-to-grasp length spans forearm and hand.

Positions, skinIndices, skinWeights, indices and gripDelta are flat numeric arrays. Apply gripDelta as a relative morph before skinning, scaled by the desired grasp amount. Skin indices reference bone order in bones, each entry with name, head and tail. Use shorts as the garment scalar per vertex.
