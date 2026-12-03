# PresetTagger

An After Effects ScriptUI panel for describing animation presets (`.ffx`) in plain language. It saves a description and tags, along with the preset's effect settings, as a JSON file that an AI tool can search.

## Why

To capture artist-written intent about how a preset works.

## Installation

1. Copy `PresetTagger.jsx` into After Effects' `Scripts/ScriptUI Panels` folder.
2. In the **Scripting & Expressions** settings, enable **Allow Scripts to Write Files and Access Network**.
3. Restart After Effects.
4. Open **Window > PresetTagger.jsx**.

## Example Output

```json
{
  "name": "smoke",
  "presetPath": "/path/to/User Presets/smoke.ffx",
  "description": "Blurry, curly smoke that rises along a tapered stroke.",
  "tags": ["smoke", "wispy", "blurry", "moving"],
  "effects": [
    {
      "name": "Wave Warp",
      "matchName": "ADBE Wave Warp",
      "children": [
        { "name": "Wave Height", "matchName": "ADBE Wave Warp-0002", "value": 88 }
      ]
    }
  ],
  "transform": []
}
```

Properties can also include shape layers, solids, keyframes, and masks depending on how many parts of a layer were selected when saving the preset. (You can select quite a lot before saving your preset!)

## Limitations

- No preview image is saved, and results are not checked visually unless this information is passed with an MCP that can read images, place layers, etc.
