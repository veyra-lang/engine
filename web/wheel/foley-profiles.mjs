// Contact patch, material break-up and joint spacing in metres.
// The order is the board index in world.vey. There is deliberately no
// default wood sound for an unsupported wheel or a gap.
export const tracks = [
  // bed Hz, bed Q, grain, grain pitch, loudness, joint spacing, skid brightness
  [804, 0.6, 'grain', 0.77, 0.77, 1.21, 1.3], // bread
  [373, 1.16, 'wood', 0.94, 1, 0.872, 1.72], // maple
  [676, 0.67, 'peel', 0.56, 0.67, 1.56, 1.2], // book
  [2084, 2.7, 'clack', 1.13, 0.8, 1.78, 1.19], // tin
  [1718, 1.67, 'knock', 1.19, 0.85, 1.15, 1.44], // turner
  [1456, 3.61, 'creak', 1.05, 1, 0.486, 1.42], // spring
  [255, 0.99, 'pop', 0.42, 0.94, 1.13, 1.66], // jelly
  [498, 1.32, 'knock', 0.691, 0.91, 0.369, 2.06], // belt
  [437, 0.74, 'peel', 0.49, 0.85, 0.689, 1.63], // honey
  [912, 0.93, 'creak', 0.77, 0.777, 0.421, 1.54], // rope
  [2684, 3.1, 'porcelain', 1.245, 0.69, 2.041, 1.82], // plate
  [1026, 3.94, 'clink', 0.756, 0.817, 1.86, 2.44], // brass
  [1812, 0.672, 'crust', 1.029, 0.821, 0.789, 1.54], // wafer
  [3348, 1.61, 'glass', 0.792, 0.712, 3.342, 1.71], // ice
  [485, 1.15, 'wood', 1.226, 0.772, 0.615, 2.31], // suspended board
  [242, 2.85, 'clack', 0.411, 0.978, 1.12, 3.44], // drum
  [681, 1.34, 'knock', 0.966, 1, 0.916, 2.27], // pavers
  [519, 0.55, 'felt', 0.791, 0.515, 2.831, 1.74], // table runner
  [539, 2.57, 'tap', 0.723, 0.829, 1.739, 2.68], // spoon
  [1058, 0.75, 'crunch', 0.91, 0.826, 0.656, 1.57], // toast
  [606, 0.833, 'nut', 0.714, 0.914, 1.026, 1.815], // tart
]

// Rind resonance, edge sound, pitch, raised motifs per turn, accent level.
// Profile order is the permanent save ID of each wheel, never its shop slot.
export const rinds = [
  [354, 'tap', 0.91, 3, 0.44], // Alpine Gold
  [415, 'felt', 1.208, 6, 0.45], // Daisy Wax
  [592, 'brush', 0.96, 2, 0.61], // Rosemary
  [407, 'pop', 0.76, 3, 0.47], // Moonberry
  [311, 'pop', 0.871, 5, 0.43], // Wildberry
  [512, 'nut', 0.854, 3, 0.47], // Garden Pea
  [382, 'felt', 0.797, 4, 0.41], // Rosemilk
  [661, 'clink', 1.083, 2, 0.52], // Raindrop
  [838, 'crust', 1.322, 6, 0.38], // Honeycomb
  [287, 'wood', 0.756, 4, 0.42], // Woodland
  [886, 'grit', 1.138, 5, 0.496], // Sea Salt
  [344, 'creak', 0.77, 4, 0.388], // Lifeline
  [1580, 'glass', 1.192, 2, 0.42], // North Light
  [707, 'pop', 1.17, 2, 0.49], // Koi Pond
  [1031, 'brush', 1.316, 3, 0.51], // Cloudbreak
  [540, 'crack', 0.896, 2, 0.376], // Harbor Fire
  [1346, 'clack', 0.742, 4, 0.58], // Brass Rail
  [519, 'peel', 0.785, 3, 0.433], // Taffy Twist
  [244, 'nut', 0.68, 6, 0.464], // Cocoa Nib
  [1543, 'beads', 1.34, 3, 0.68], // Mint Stripe lights
  [428, 'crunch', 1.31, 2, 0.49], // Sundae
  [618, 'rattle', 0.68, 4, 0.615], // Night Train
  [1166, 'porcelain', 1.358, 3, 0.438], // Nacre
  [821, 'brush', 0.514, 2, 0.634], // Blue Current
  [509, 'pop', 0.991, 4, 0.469], // Lagoon
  [369, 'clink', 0.591, 6, 0.469], // Porthole
  [1884, 'glass', 1.4, 3, 0.43], // Sea Glass
  [1047, 'beads', 0.912, 4, 0.536], // Coral Lace
  [1169, 'peel', 1.421, 4, 0.583], // Paper Wind
  [773, 'brush', 0.714, 5, 0.49], // Silk Fan
  [488, 'grit', 0.767, 3, 0.377], // Flight
  [949, 'creak', 1.526, 4, 0.357], // Tailwind
  [193, 'knock', 0.417, 2, 0.625], // Downbeat
  [743, 'grain', 1.379, 6, 0.481], // Dragonfruit
  [1191, 'glass', 0.921, 3, 0.484], // Stargazer
  [1130, 'clink', 1.459, 1, 0.528], // Halo
  [629, 'rattle', 1.99, 2, 0.421], // Liftoff
  [1431, 'beads', 1.758, 2, 0.428], // Comet
  [188, 'felt', 0.613, 2, 0.565], // Umbra
  [793, 'porcelain', 0.724, 4, 0.54], // Daybreak
]
