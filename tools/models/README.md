# How the people and animals were made
Kept so the models can be changed later. The game does not need these files to run.
- `animals/`: `species.py` describes each animal's body and coat, `make.py NAME` writes `assets/wild`. Needs Python with numpy, scipy, scikit-image, xatlas and Pillow.
- `people/`: `cast.py NAME` builds a character, `pack.py NAME` writes `assets/people`. Also needs Blender's `bpy` module, and the raw MakeHuman CC0 data, which is not included. `simplify.mjs` needs the npm package `meshoptimizer`.
Set `MAKEHUMAN_DATA` to the `assets` folder of the npm package `ara3d-data` 1.4.0 before building a person.
