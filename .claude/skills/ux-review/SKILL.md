---
name: ux-review
description: Use when reviewing how the product feels to use - the Studio, the Themes page, the card editors, the documentation site and its examples - as a designer, a UX researcher and a product manager would. For a release, after a large change to a page, or when asked whether something is clear, intuitive or cluttered.
---

# A review of how it is to use

The other checks say that a page works. This one asks whether it is the right page. It questions the
structure first, and single controls last.

## What makes it worth doing

- **Use the product, do not look at pictures of it.** The reviewer drives the development instance
  (skill `dev-instance`) and the built site in a browser, does the tasks below, and takes pictures at
  each step. A review from the source, or from the documentation's pictures, misses what is wrong
  with the structure.
- **One page at a time, each with the same attention.** A page that is the last item of a long list
  is not reviewed.
- **Nothing is settled by being there.** The present layout, the number of columns, every button and
  every page may be questioned. The brief names the few decisions that the maintainer has made, and
  says nothing else in the present design's defence.
- **Measure before judging.** For every page: how much of the window each area takes, and what that
  area is for; the controls in view; the levels of nesting; how many ways there are to do one thing;
  the presses from an intention to its result, and how far apart they are.

## Three points of view

Each is a review of its own, with its own report, by someone who has not built what is reviewed.

- **Designer**: hierarchy, proportion, rhythm, density, consistency between pages, what draws the eye
  first and whether that is what matters most. Would this look modern beside the best tools of today?
- **UX researcher**: does the tasks as someone new and as someone who comes daily. Writes down
  every hesitation, wrong guess, dead end and word that had to be learned.
- **Product manager**: what each page is for, who comes to it and what they leave with; what earns
  its place, what is missing, and what would be cut with nobody missing it.

## The questions, for every page

1. What is this page for? Does the largest area serve that, or something rarer?
2. Can a newcomer say within five seconds what to do first?
3. Is the thing changed where the change is made, or does one press here to change something there?
4. Which controls do nearly the same? Which are there because they could be, not because they help?
5. What is shown always that is wanted seldom?
6. Which levels, groups, titles and explanations could go with nothing lost?
7. Is every word one that the user would use? Is a sentence there because the design does not say it?
8. Does it stay flexible: can every option still be reached, in the interface alone?
9. Does anything jump, cover something else or need remembering from another place?
10. What would the best tool of this kind do here?

## The pages and their tasks

| Page | Do this |
|---|---|
| Tangrams (the list) | Find one by what it does. Say which are yours. Start something new. |
| New tangram | Start with no plan. Start from a light you have. |
| The editor | Build a button, save it, put a heading over it and a section around both; use the saved one in it; change it and get back. Change a standard tangram and undo that. Let each use choose the light. Repeat a part for each light. Try it with a light that is unavailable. |
| Themes | Change the look everywhere. Make the corners smaller. Make a theme of your own and get rid of it. |
| Compatibility, Import | Say what it is for. Bring in one from a file. |
| Card editors on a dashboard | Add a card for a light, then change its icon and its press. |
| The documentation | From the first page to a working card. Find an option by what it does. Copy an example and change it. Compare with the card you use now. |
| Its examples | Say what each one shows and why one would want it. Does it look like something one would put on a dashboard? |

At a desk (1440 and 1920 wide), on a tablet (1024) and on a phone (390), light and dark.

## The report

- First, the one thing that would improve the product most, said plainly, even if it means starting a
  page again. If the structure is wrong, no list of small findings hides it.
- Then each page: what it is for, its measurements, a verdict (keep, change, start again), and its
  findings by how much they get in the way, each with the picture and what to do instead.
- What is good and should stay.
- Nothing is changed during the review. The findings go to the maintainer as proposals, with
  drawings for a change of structure.
