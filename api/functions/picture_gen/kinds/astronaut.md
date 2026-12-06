Kind: astronaut, a tower in the tower-defence battles (astronaut). One standing frame, seen at about 128 px. One drawing
is one level of the astronaut: a redraw with a change note is the same astronaut at its next level (AS1, ADR-0059).

- Canvas: 256 x 256. Boot soles on y 250, centred left to right.
- Anchor: bottom-centre (128,256).
- Build it as STYLE.md section 6: a white suit with class-colour panels, a round glass helmet (centre (126,94),
  r 50), the head inside it, a collar, mittens (no fingers), and a friendly gadget held in the front mitten.
- Group the parts with the ids in STYLE.md section 9, so frames can be made by moving groups: `arm-front` (its first
  path starts at the shoulder; the gadget and the front mitten inside it), `gadget`, and inside the gadget a soft
  `lens-glow` circle at the end that works; `helmet` with the `glass` circle (centre (126,94), r 50) and the `head`
  group inside the glass. Put no transform on a group that contains the helmet.
- Pose: three-quarter view, facing the viewer's right.
- Background: none. Real transparency; no ground line and no shadow.
- Outline: 7, inner lines 4, fine detail 3.
- Cast (STYLE.md, owner decision 2026-11-15): every human character is a white European man in the friendly toy style,
  with short hair; use the skin, blush and hair colours of STYLE.md section 6.
- The gadget is a friendly tool (a lamp, a bubble wand, a snow blower), never a gun or a blade. Copy the example's
  body, helmet and pose, not its gadget; ignore the class name in its top comment.
- A redraw for the next level makes the astronaut look stronger in one or two ways everyone can see: a bigger gadget,
  a brighter glow, shoulder pads, a badge shape on the chest. Keep the same face, suit colours, pose and helmet place,
  so it is clearly the same astronaut.
- Safety: friendly, never frightening, for ages 5-7; no weapons, blood or gore; no letters, numbers or letter-like shapes.
