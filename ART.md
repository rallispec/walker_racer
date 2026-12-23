# Optional swamp art

The original look uses *Swamp Environment 42 Assets* by PackDev, sold on CGTrader under its Royalty Free License. That licence allows use inside a game but not sharing the files, converted or not, so they are not in this repository. Without them the race uses stand-ins made in code.

If you have bought the pack, convert the parts you want to these names and put them in `public/swamp/`. Any file you leave out keeps its stand-in.

| Files | What they are |
| --- | --- |
| `tree_00.glb`, `tree_01.glb`, `tree_02.glb`, `tree_03.glb`, `tree_05.glb` | Trees, `SM_Tree_00` and so on |
| `plant_02.glb`, `plant_03.glb`, `plant_07.glb` | Plants, `SM_Plant_02` and so on |
| `sticks_large_00.glb`, `sticks_large_01.glb`, `rocks_small_01.glb` | Sticks and stones |
| `bark_c.webp`, `mud_c.webp` | Colour textures that tile |
| `bark_n.webp`, `mud_n.webp`, `water_n.webp` | Normal maps that tile |

Mesh data in the GLB files is z up, in metres.

## Do not publish them

- Git ignores these files. Do not force-add them.
- Use `npm run demo` for a build to host. It puts them in one encrypted pack. `npm run build` refuses to run while they are present.
- Do not commit `dist/` or attach it to a release: the key to the pack is in the built JavaScript.
