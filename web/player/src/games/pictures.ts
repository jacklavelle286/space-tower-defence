/** UX6 (scope-ui-navigation §5.2): each game's tile picture. Flashcards and Word Lab are drawn for it; the others
 *  reuse their game's art. */
export const GAME_PICTURES: Readonly<Record<string, string>> = {
  flashcards: "/assets/ui/tile-flashcards.svg",
  "alien-match": "/assets/common/alien-blob-walk-01.png",
  "rocket-countdown": "/assets/activity/obj-rocket.png",
  "word-lab": "/assets/ui/tile-word-lab.svg",
  "colony-run": "/assets/platform/nova-l1-run-01.png",
};
