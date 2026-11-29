---
title: The Studio
description: The panel in Home Assistant where tangrams are built, tried and shared.
sidebar:
  order: 2
---

**Tangram Studio** in Home Assistant's sidebar (for administrators) lists the tangrams in
`config/tangram/`, with where each one is used. From there:

- **New tangram** starts one, from a kind of component (a button, a list, a section, a pop-up, a
  footer...) or from a tangram you have.
- **Import** reads a tangram someone shared, from pasted YAML or a file.
- **Reload files** reads the folder again after its files were changed by hand.

## The editor

Opening a tangram shows three panes on a wide screen.

**Structure**, on the left: the component and its parts as a tree (a button's sub-buttons, a
list's rows, a section's cards), with an **Add** menu on each list and a handle to drag a part to
another place. Below it are the tangram's parameters and slots, **About** (its description and
the places that use it) and **YAML**, the whole file as text.

**The preview**, in the middle, draws the tangram as a dashboard would, with Home Assistant's own
states:

- **Half**, **Section** and **Wide** set its width; **Only at this width** makes the options changed
  in the inspector apply at that width only (see
  [a different look at each width](/ha-tangram-studio/components/tangrams/#a-different-look-at-each-width)).
- The theme, and light or dark, can be changed for the preview alone.
- **Try it with** gives the parameters sample values.
- **Entity states** makes up a state for any entity it uses (unavailable, a long name, a value),
  seen only here; pressing a part on a made-up state does not reach Home Assistant.
- **Variants** are named cases kept in the file: parameters, slot contents and made-up states. The
  screenshot check takes a picture of each; **All at once** shows them side by side, and **Keep as a
  variant** saves what the preview shows now.
- **Arrange** turns the preview into a builder: a press selects a part instead of doing what it
  does, a drag moves it to another list that takes it, a palette above the preview gives parts to
  drag in, and a selected card in a section has a handle on its edge that sets its width. Parts go
  only into lists; there is no free positioning.

**The inspector**, on the right, edits the selected part in four tabs, **General**, **Actions**,
**Conditions** and **Look**, as the dashboard's card editors do. The link beside an option makes it
a parameter, so each use can set it.

**Save** writes the file. When the tangram is used elsewhere, the places that would change are
listed first. **Undo**, **Redo** and **Discard changes** work on the draft, which is kept while the
page is reloaded.

## On smaller screens

In a narrower window the editor shows the preview beside one panel, with tabs for Structure and
Options. On a phone it shows one pane at a time, with Structure, Preview and Options in a bar at
the bottom; picking a part in the structure opens its options. Duplicate, Export, Rename and Delete
move into the ⋮ menu.

## Sharing

**Export** gives the tangram, and every tangram it uses, as YAML to copy or download. It leaves out
the entity ids of your house: each one becomes a parameter or a placeholder, as you choose, and
variants get made-up entities. **Import** has the importer pick their own entities for the
placeholders, skips tangrams that are already the same, and replaces or renames one that differs.
