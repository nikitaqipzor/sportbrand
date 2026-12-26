# Athletica anatomical mannequin

The distributed athlete.json is a derived MakeHuman HM08 mesh. The shape, rig and skinning source files below are explicitly released under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). This notice records provenance. The attribution applies to body data only.

Original shape and morph work by Manuel Bastioni (2014). MakeHuman release credits include Data Collection AB, Joel Palmius and Jonas Hauquier (2020–2021).

## Inputs

Sources from [makehumancommunity/makehuman, revision a8bc2d5](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data).

- [Base mesh](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/3dobjs/base.obj)
- [Adult male morph](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/targets/macrodetails/caucasian-male-young.target)
- [Muscular shape](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/targets/macrodetails/universal-male-young-maxmuscle-averageweight.target)
- [Joint definitions](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/rigs/default.mhskel)
- [Weights](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/rigs/default_weights.mhw)

## Adaptation

The build script applies both morphs to the rest vertices and joint landmarks, retargets proportions to the athlete used in the app, keeps body and eye surfaces, triangulates faces and consolidates weights into 19 segments with up to four influences per vertex. An additional rest-space sculpt broadens the shoulders and models the chest, back, abdomen, arms and legs. A shorts mask and a relative grip shape derived from the phalange weights are included.

The character is a stylized instructional mannequin. The geometry, hand pose and material zones are approximations. No captured motion is included in this asset.
