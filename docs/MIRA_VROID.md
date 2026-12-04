# Building Captain Mira in VRoid Studio

Reference: `docs/reference/captain-mira.webp`. VRoid Studio is free (vroid.com, Windows/Mac).
The app poses and animates her automatically (hand at the hat brim, hand on hip,
knee bent, wink + smile, blinking, swaying hair). You only build the character.

## Look (match the reference)
- **Hair:** long, wavy, dark brown (#5a3426), side-swept bangs; turn on hair physics (sway).
- **Eyes:** large, warm brown (#7a4126), bright highlights. **Face:** cheerful; keep the
  default expressions (Joy, Blink, Blink_L/R, A) since the app uses them.
- **Skin:** light (#ffe3d2), soft pink blush.
- **Outfit:**
  - black long captain coat with red lining and gold trim, gold buttons, big turned-back
    cuffs, gold epaulettes;
  - white off-shoulder ruffled blouse; black corset with two rows of gold buttons;
  - red sash, brown belt with gold buckle;
  - black shorts with gold trim, thigh strap;
  - black boots with folded cuffs.
  Use the outfit presets closest to this and paint colours/trims in the texture editor.
- **Hat:** VRoid has no tricorn. Options: a VRoid/Booth hat accessory, or leave the hat
  off and I'll add a tricorn (gold skull + red feather) attached to her head bone in code.
- **Accessories (optional):** anchor earrings, ship-wheel choker pendant.

## Export
1. Camera/Export → **Export as VRM** (VRM 1.0 preferred; 0.x also works).
2. In the export options, **reduce**: polygons ~ "Low/medium", texture atlas **2048 or 1024**,
   materials merged. Target **under 10 MB** so phones load her fast.
3. Name the file `mira.vrm`.

## Deliver
Upload to GitHub at `web/assets/mira/mira.vrm` (GitHub web: Add file → Upload files,
max 25 MB), or send it here. Then tell Claude, who will check the renders, tune the
pose and deploy.
