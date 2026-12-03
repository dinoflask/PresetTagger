// PresetTagger.jsx - describe an .ffx preset and save its effect settings as JSON.
// Install in the "ScriptUI Panels" folder, restart After Effects, open from the Window menu.
(function (thisObj) {
    var SECTION = "PresetTagger", KEY = "outDir";
    var presetFile = null;
    var outDir = app.settings.haveSetting(SECTION, KEY)
        ? new Folder(app.settings.getSetting(SECTION, KEY)) : null;

    // ---------- JSON writer (ExtendScript may not provide JSON) ----------
    function quote(s) {
        return '"' + String(s).replace(/[\\"\u0000-\u001f\u2028\u2029]/g, function (c) {
            if (c === '"' || c === "\\") return "\\" + c;
            return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4);
        }) + '"';
    }
    function toJSON(v, pad) {
        pad = pad || "";
        var inner = pad + "  ", parts = [], i, k;
        if (v === null || v === undefined) return "null";
        if (typeof v === "number") return isFinite(v) ? String(v) : "null";
        if (typeof v === "boolean") return String(v);
        if (typeof v === "string") return quote(v);
        if (v instanceof Array) {
            for (i = 0; i < v.length; i++) parts.push(inner + toJSON(v[i], inner));
            return parts.length ? "[\n" + parts.join(",\n") + "\n" + pad + "]" : "[]";
        }
        for (k in v) {
            if (v.hasOwnProperty(k)) parts.push(inner + quote(k) + ": " + toJSON(v[k], inner));
        }
        return parts.length ? "{\n" + parts.join(",\n") + "\n" + pad + "}" : "{}";
    }

    // ---------- Reading properties ----------
    function interpName(type) {
        if (type === KeyframeInterpolationType.HOLD) return "hold";
        if (type === KeyframeInterpolationType.BEZIER) return "bezier";
        return "linear";
    }
    function easeList(eases) {
        var out = [];
        for (var i = 0; i < eases.length; i++) {
            out.push({ speed: eases[i].speed, influence: eases[i].influence });
        }
        return out;
    }
    function readProperty(prop, startTime) {
        var info = { name: prop.name, matchName: prop.matchName };

        if (prop.propertyType !== PropertyType.PROPERTY) { // a group: go deeper
            info.children = [];
            for (var i = 1; i <= prop.numProperties; i++) {
                info.children.push(readProperty(prop.property(i), startTime));
            }
            return info;
        }
        if (prop.propertyValueType === PropertyValueType.NO_VALUE ||
            prop.propertyValueType === PropertyValueType.CUSTOM_VALUE) {
            info.unreadable = true; // e.g. curves or gradients: scripts cannot read these
            return info;
        }
        try {
            if (prop.numKeys > 0) {
                info.keyframes = [];
                for (var k = 1; k <= prop.numKeys; k++) {
                    var key = {
                        time: prop.keyTime(k) - startTime,
                        value: prop.keyValue(k),
                        interpIn: interpName(prop.keyInInterpolationType(k)),
                        interpOut: interpName(prop.keyOutInterpolationType(k))
                    };
                    try {
                        key.easeIn = easeList(prop.keyInTemporalEase(k));
                        key.easeOut = easeList(prop.keyOutTemporalEase(k));
                    } catch (noEase) {}
                    info.keyframes.push(key);
                }
            } else {
                info.value = prop.value;
            }
            if (prop.canSetExpression && prop.expression !== "") {
                info.expression = prop.expression;
            }
        } catch (e) {
            info.unreadable = true;
        }
        return info;
    }

    // An .ffx can't be read directly, so apply it to a temporary solid and inspect that.
    function inspectPreset(comp, file) {
        var selected = [], i;
        for (i = 0; i < comp.selectedLayers.length; i++) selected.push(comp.selectedLayers[i]);

        var solid = null, source = null;
        app.beginUndoGroup("Inspect preset");
        try {
            solid = comp.layers.addSolid([0, 0, 0], "__preset_probe", comp.width,
                comp.height, comp.pixelAspect, comp.duration);
            source = solid.source;
            // applyPreset affects every selected layer, so select only the probe.
            for (i = 1; i <= comp.numLayers; i++) comp.layer(i).selected = false;
            solid.selected = true;
            var startTime = comp.time;
            solid.applyPreset(file);

            var data = { effects: [], transform: [] };
            var effects = solid.property("ADBE Effect Parade");
            for (i = 1; i <= effects.numProperties; i++) {
                data.effects.push(readProperty(effects.property(i), startTime));
            }
            var transform = solid.property("ADBE Transform Group");
            for (i = 1; i <= transform.numProperties; i++) {
                var p = transform.property(i);
                if (p.isModified) data.transform.push(readProperty(p, startTime));
            }
            return data;
        } finally {
            if (solid) solid.remove();
            if (source) source.remove();
            for (i = 0; i < selected.length; i++) selected[i].selected = true;
            app.endUndoGroup();
        }
    }

    // ---------- Panel ----------
    var win = (thisObj instanceof Panel) ? thisObj
        : new Window("palette", "Preset Tagger", undefined, { resizeable: true });
    win.orientation = "column";
    win.alignChildren = ["fill", "top"];

    var pickBtn = win.add("button", undefined, "Choose preset (.ffx)");
    var presetLabel = win.add("statictext", undefined, "No preset chosen", { truncate: "middle" });

    win.add("statictext", undefined, "Description (what does it look like?)");
    var descInput = win.add("edittext", undefined, "", { multiline: true });
    descInput.preferredSize = [260, 80];

    win.add("statictext", undefined, "Tags (comma separated)");
    var tagInput = win.add("edittext", undefined, "");

    var folderBtn = win.add("button", undefined, "Choose save folder");
    var folderLabel = win.add("statictext", undefined,
        outDir ? outDir.fsName : "No folder chosen", { truncate: "middle" });

    var tagBtn = win.add("button", undefined, "Tag preset");
    var status = win.add("statictext", undefined, "", { truncate: "end" });

    pickBtn.onClick = function () {
        var f = File.openDialog("Choose an animation preset");
        if (!f) return;
        if (!/\.ffx$/i.test(f.name)) { alert("Please choose an .ffx file."); return; }
        presetFile = f;
        presetLabel.text = File.decode(f.name);
        descInput.text = "";
        tagInput.text = "";
        status.text = "";
    };

    folderBtn.onClick = function () {
        var f = Folder.selectDialog("Where should the JSON files go?");
        if (!f) return;
        outDir = f;
        folderLabel.text = f.fsName;
        app.settings.saveSetting(SECTION, KEY, f.fsName);
    };

    tagBtn.onClick = function () {
        var comp = app.project ? app.project.activeItem : null;
        if (!presetFile) return alert("Choose a preset first.");
        if (!outDir || !outDir.exists) return alert("Choose a save folder first.");
        if (!(comp && comp instanceof CompItem)) return alert("Open a composition first.");
        if (descInput.text.replace(/\s/g, "") === "") return alert("Write a description first.");

        var tags = [], raw = tagInput.text.split(",");
        for (var i = 0; i < raw.length; i++) {
            var t = raw[i].replace(/^\s+|\s+$/g, "");
            if (t) tags.push(t);
        }

        try {
            var base = File.decode(presetFile.name).replace(/\.ffx$/i, "");
            var out = new File(outDir.fsName + "/" + base + ".json");
            if (out.exists && !confirm(base + ".json already exists. Replace it?")) return;

            var data = inspectPreset(comp, presetFile);
            var record = {
                name: base,
                presetPath: presetFile.fsName,
                description: descInput.text,
                tags: tags,
                effects: data.effects,
                transform: data.transform
            };

            out.encoding = "UTF-8";
            if (!out.open("w")) {
                throw new Error("Can't write the file. Enable 'Allow Scripts to Write Files " +
                    "and Access Network' in Scripting & Expressions preferences.");
            }
            out.write(toJSON(record));
            out.close();
            status.text = "Saved " + base + ".json (" + data.effects.length + " effects)";
        } catch (e) {
            alert("Tagging failed: " + e.toString());
        }
    };

    win.onResizing = win.onResize = function () { this.layout.resize(); };
    win.layout.layout(true);
    if (win instanceof Window) { win.center(); win.show(); }
})(this);
