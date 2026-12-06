// The shared animator (Gate M, AM0): frames from one drawn frame by transforms (art/STYLE.md §11).
export { animate, BASE, CANVAS, FIT_MARGIN, fitScale, frame, movingParts, neutralise, WALK, type Box, type Pose, type Row } from "./animator";
// The astronaut motions and shop cards (Stage AS, AS1).
export {
  ACTION,
  animateAstronaut,
  astronautCard,
  astronautFit,
  astronautFrame,
  astronautParts,
  CARD_HELMET,
  DRAWING_HELMET,
  helmetOf,
  IDLE,
  LOCKED,
  lockedCard,
  neutraliseAstronaut,
  type AstronautPose,
} from "./astronaut";
