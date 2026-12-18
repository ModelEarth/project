# Agent notes for the 3D worlds

README.md describes the shared files and how the worlds fit together.

## About scene builds

New scenes are made with the scene builder, project/builder. Its guidance is in [project/builder/AGENTS.md](../../builder/AGENTS.md).

- The builder writes each scene to the webroot's scenes repo, in `scenes/<topic>/<scene folder>`. The topic is the location's goal, such as `water`, or `new` when no theme is chosen. Earlier builds move to `scenes/archive`.
- Builds may read the scenes in this folder (goals/world) for ideas and reusable modules, but never change them.
- Facts that later builds should reuse (a real place's parts, processes, figures, limits and sources) go in a section titled exactly **Facts for Scene Builds**. For a builder location, that's `project/builder/config/<location>/README.md`, which the builder's prompt reads. See project/builder/AGENTS.md for what goes in the section.
