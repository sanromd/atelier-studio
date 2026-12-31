# Pilot: design one child's dress and sew a toile

This guide is for the pilot user, a home dressmaker with a sewing machine and an overlocker. In the pilot you design one child's dress in atelier-studio from your own inspiration board, sew a toile in calico, and record what worked and what did not. Your record decides what the app does next (plan section 10, phase 3), including whether it should learn to find garment parts in photos by itself (plan section 9).

The app: https://atelier-studio.s5fjt2rvcn.workers.dev. Use Chrome, Edge, or Firefox on a Windows or Linux computer.

Time: about 1 hour to design, 1 hour to print or project and cut, and 3 to 5 hours to sew and fit the toile (inferred).

## Before you start

- Your projects, photos, and measurements stay in this browser on this computer. Nothing is sent anywhere.
- Export the project as a `.zip` at the end of each session (Project bar, **Export project (.zip)**). The `.zip` is your copy and your hand-in.
- Use a label such as "Child A" for the wearer. Do not type a child's name in the app.
- Do not put a photo of a child's face on the board. Use photos of garments, drawings, and fabric.
- Have a tape measure, a steel rule of 30 cm or longer, calico or another plain medium-weight cotton, and the usual sewing kit.

## 1. Make the board

1. Open the **Board** view. Click **New project** and type a title.
2. Click **Add images**, or drag photos, sketches, and fabric swatches onto the board.
3. For each image, set **Kind** to Photo, Sketch, or Swatch.
4. Select an item and write in **Note** what you like about it.
5. Click **Add text** for ideas that have no picture.
6. Under **Brief lines**, add the occasion, the traditions to respect, and what to keep or avoid.

## 2. Mark the elements you want

1. Select an image and click **Mark regions**.
2. Choose **Polygon** or **Freehand**. Draw an outline round one element, for example a neckline.
3. Set **Element** to the part it shows (Neckline, Collar, Sleeve, Bodice, Waist, Skirt, Hem, Trim, Motif, or Colour).
4. In **Note**, write what you want from it, for example "this skirt fullness, but shorter".
5. Click **Confirm**. Repeat for every element you want in the dress.
6. Click **Back to the board**.

The Palette view is optional for the toile. Use it if you want to plan the colours of the final dress.

## 3. Measure the wearer

1. Open the **Measurements** view. Click **Add a wearer** and keep the label "Child 1", or type another label.
2. Under **Start from a standard size**, pick the height nearest to the child. Click **Fill suggestions**. Greyed values are suggestions, not measurements.
3. Measure the child in light clothes. Follow **How to measure** for each field.
4. Type each measured value. Click **Confirm** for each value.
5. Measure these eight values for every dress: height, chest, waist, hip, back waist length, arm length, shoulder length, and waist to floor.
6. Also measure head, neck, upper arm, and wrist. Without them, the engine estimates them from chest or height.
7. Measure the head with care. The engine uses it to check that the dress goes over the head.
8. Click **Save these values with today's date**. Then click **Draft the pattern for this wearer**.

The pattern, print, and projector views show "Measurement not confirmed" until every value that the dress uses is confirmed.

## 4. Choose the components

1. Open the **Design** view. Click **Start the design**.
2. Click **Plain dress**, or click **From example** D1 to D4 to start from an example.
3. For each slot (bodice, neckline, collar, sleeve, waist, skirt, hem, closure), choose the component that is nearest to your marked region.
4. Set the parameters of each component. The app keeps each value inside its range.
5. Under **Equipment**, tick Sewing machine and Overlocker.
6. Under **Fabric widths**, type the width of your calico in cm. Measure it from selvedge to selvedge.
7. Look at the **Front flat** after each change. It shows the front of the dress at the size of the Pattern view.
8. Read every check, seam check, and tolerance row. Change the design until every row passes.

Components marked "new, not sewn as a toile yet" are drafted and checked by the engine, but nobody has sewn them yet. Your toile is their first test.

If the app gives no component for an element you marked, choose the nearest one. Write the gap in the feedback form (section 9, question 4).

## 5. Confirm the seam allowances

Before you cut, read the table in section 8. Tick each row that you agree with, or write the value you use. Then open the **Pattern** view and read **Sewing information** for each piece. It gives the seam type and the allowance of each edge.

## 6. Print or project the pattern

### Print

1. Open the **Print** view. Choose your printer's page size (A4 for most home printers).
2. Select all pieces. Choose **Cutting dimensions only** for long rectangles, for example a sash or a frill strip.
3. Click **Download PDF**. Print every page at 100 % (actual size), not "fit to page".
4. Measure the 10 cm test square with the steel rule. Type the result in mm and click **Record**.
5. If the square is more than 0.5 mm off, do not use the pages. Check the printer setting and print again.
6. Join the tiles: trim or fold each tile on its top and left edge, and match the tile names and the guides.

### Projector

1. Open the **Projector** view. Mark the four corners of the projected area on the table with tape.
2. Measure the area. Type the width and length in cm.
3. Click **Calibrate**. Drag the four circles onto the four marks. Click **Save calibration**.
4. Click **Start the grid test**. Measure the five yellow 100 mm squares with the steel rule.
5. Type the five results in mm and click **Save the results**. Each square must be within 1 mm.
6. If the test fails at the corners, make the usable area smaller and run the test again.
7. Select the pieces and click **Open the projector**. Use **Mark one cut** after you cut each piece.

## 7. Cut, sew, and fit the toile

1. Cut every piece from calico. Lay each grainline parallel to the selvedge.
2. Transfer every notch, the fold lines, the centre front and centre back, the placket or zip ends, and the button marks.
3. Leave out embroidery, lace, and trims. Cut the toile skirt to full length, so you can check the hem.
4. Follow the steps in the **Assembly** section of the Pattern view, in order. Write down the number of any step that is unclear or wrong.
5. Use the seam types from the app. On a toile you can leave the edges unfinished, except where a step depends on the finish.
6. Put the toile on the child and check each row of the fitting list in section 9.
7. Mark changes on the toile with a pen or with pins. Take photos of the toile on a dress form or on a hanger, not of the child.

Safety rules stay in every design: no cords at the neck, tie ends of 35 cm or less, no small hard parts for a size-110 child, and a hem at least 15 cm above the floor. If a check in the app shows a safety problem, do not ignore it. Write it in the form.

## 8. Seam allowances to confirm before the toile

These are the engine's default seam allowances per seam type (folk-dress-atelier `dressgen/sewing.py`; recalled home-sewing practice, medium confidence). The minimum is the smallest allowance for which the app gives no flag. A component can use a different allowance on one edge (for example 1.5 cm on growth seams); the Pattern view shows the allowance of every edge.

| Seam type | Default allowance (cm) | Minimum (cm) | Agreed? Or your value (cm) |
|---|---|---|---|
| Plain seam, edges overlocked | 1.0 | 0.6 | |
| Plain seam, pressed open, edges overlocked | 1.5 | 1.0 | |
| French seam | 1.0 | 1.0 | |
| Flat-felled seam | 1.5 | 1.5 | |
| Gathered seam, overlocked | 1.0 | 1.0 | |
| Enclosed in a waistband or band | 1.0 | 0.6 | |
| Plain seam inside a lining (no finish) | 1.0 | 0.6 | |
| Bias-bound edge | 0.6 | 0.6 | |
| Faced or lined (bagged) edge | 0.6 | 0.6 | |
| Edge turned under and topstitched | 1.0 | 0.6 | |
| Hem, double fold | 2.0 | 1.0 | |
| Hem, narrow rolled | 1.0 | 1.0 | |
| Hem, turned up and catch-stitched by hand | 4.0 | 2.0 | |
| Hem, turned in with the lining and slip-stitched | 2.5 | 1.0 | |

Also tell us: which overlocker stitch you use (3-thread or 4-thread), and whether you prefer a different seam type anywhere.

## 9. Feedback form

Fill in this form after the fitting. Give it to the project owner with the exported `.zip` and the photos of the toile.

**About the design**

1. Date of the fitting, and the wearer's label and height (cm):
2. The components and parameters you chose (or say "see the .zip"):
3. For each region you marked: the element, the component you chose, and how close the toile came to it (close, partly, not at all):
4. Elements you wanted that no component could make:
5. Parameters you wanted but could not set:

**Would vision have helped?** (plan section 9)

6. How long did marking the regions take, in minutes?
7. Was it hard to draw the outlines by hand? (yes, a little, no) What was hard?
8. Would it help if the app outlined a part when you click on it? (yes, maybe, no)
9. Would it help if the app proposed the element type and the component from your photo? (yes, maybe, no)
10. Would it help if the app proposed parameters, such as neckline depth or skirt fullness, from your photo? (yes, maybe, no)
11. Which images would you want the app to read: photos, sketches, drawings, or folk-dress pictures?

**Pattern and printing**

12. Print or projector? Page size, and the measured test square or grid results (mm):
13. Did the tiles or projected pieces line up? Where not, by how much (mm)?
14. Were any markings missing, unclear, or wrong (notches, grain, fold, labels, placket or button marks)?

**Sewing**

15. Seam allowances: the table in section 8, ticked or corrected.
16. Steps that were unclear, wrong, or in the wrong order (step number and what happened):
17. Figures that did not help (step number):
18. Time to cut, and time to sew (hours):

**Fitting** (write OK, or the change in cm)

19. Head through the neck opening without force:
20. Chest ease (fingers between dress and chest; or the pinch in cm):
21. Waist position and waist ease:
22. Shoulder seam position and neckline lie (gaping, pulling):
23. Armhole and arm lift (can the child raise both arms?):
24. Sleeve length and sleeve band or cuff fit:
25. Skirt length, and hem clearance from the floor (must be 15 cm or more):
26. Sitting, walking, and twirling:
27. Closure: easy to open and close, and lies flat:
28. Anything else a seamstress would change:

**Overall**

29. Would you cut the final fabric from this pattern after the changes above? (yes, after changes, no)
30. What would make the app more useful to you?

## What happens next

The seamstress-consultant agent reviews your design and your toile findings. Every fault it finds, and every fault in your form, is fixed in the engine or in the app before the final fabric is cut. Your answers to questions 6 to 11 decide whether phases 4 and 5 (click-to-segment and garment-part labels) start.
