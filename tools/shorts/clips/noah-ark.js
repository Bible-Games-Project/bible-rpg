// The ark of mission 3: a long line of sheep goes up the ramp and in, pair
// after pair, while a pair of lions and a pair of horses wait; Noah watches.
({
  scene: 'noah-sevenpairs',
  from: 1,
  to: 6,
  setup(S) {
    S.hide(S.god);
  },
  camera: [
    [0, 2040, 1040, 1.4],
    [1, 2040, 1040, 1.4],
    [6, 2060, 1030, 1.5],
  ],
})
