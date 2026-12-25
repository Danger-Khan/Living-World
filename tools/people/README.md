# Light, jointed copies of Imaad's six people

Makes `models/people/people.bin` and `people.json` from Imaad's models in `my-models/<name>/<name>.glb`
(man, woman, boy, girl, old_man, old_woman). His models are not changed.

1. Simplify each model twice with gltfpack (meshoptimizer), from a working folder (the scripts use `/tmp/people/`):
   - `gltfpack -i my-models/man/man.glb -o man.s.glb -si 0.02 -sa -noq -kn -km` (clean pieces, used to measure the joints)
   - `gltfpack -i my-models/man/man.glb -o man.0.008.glb -si 0.008 -sa -noq -kn -km` (the copy that is drawn)
2. `python3 build.py`: finds hip, knee, shoulder, elbow, wrist and neck from the pieces of each body, cuts the
   light copy at those heights into torso, legs, arms, hands and head, adds a pakol cap, a beard and a dupatta
   fitted to each head, and writes every corner relative to its joint.
3. `python3 pose.py` draws all six standing and mid-stride, each piece in its own colour, to check the cuts.

`js/people.js` draws each kind of person as one instanced mesh, posed from a small texture of joint matrices.
