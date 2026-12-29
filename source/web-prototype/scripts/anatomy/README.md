# Mannequin build

Run from source/web-prototype after installing dependencies.

    node scripts/anatomy/build.mjs

The optional generator requires Node and curl. It fetches five CC0 data files from the pinned MakeHuman commit on first use and verifies their SHA-256 digests before processing. Raw inputs are cached locally alongside the builder and ignored by Git. Normal app builds consume the committed public/anatomy/athlete.json directly. See public/anatomy/NOTICE.md for provenance.

## Coordinate system

Rest coordinates in metres have Y up, Z forward and origin at the centre of the hip joints. The L suffix denotes the model's left, positive X. The hand tail is the open-pose tracking landmark. A closed hand uses a separate cylinder centre aligned with the equipment and a radius-specific wrist offset.

Positions, skinIndices, skinWeights and indices are flat numeric arrays. Skin indices reference bone order in bones, each entry with name, head and tail. The fingers object contains five chains per side, each with three rest segments (root, end) and sparse [vertex, weight, ...] blend pairs. The viewer applies these once in bind space for a closed hand. The eyes list identifies the two helper meshes. Use shorts as the garment scalar per vertex.
