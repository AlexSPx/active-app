# 3D exercise motion review

The original screenshots and issue descriptions record the baseline on master `54a236f6`, reviewed on 28 December 2026.

## Follow-up verification

- The six snatches, seven cleans and four other bar paths cleared the head in the updated clips at 50 Hz. The smallest sampled distance from a head vertex to the shaft axis was 24.44 mm. The shaft radius is 14.25 mm.
- The contact check now covers 36 floor and bench clips. For 25 of them it checks torso support separately, so planted feet cannot hide a floating pelvis. The allowed floor range is 3 mm below to 15 mm above the plane at each sampled pose.
- The range checks now cover V-Bar Pullup, Elevated Cable Rows, both ring muscle-ups, Alternating Renegade Row and Weighted Sissy Squat. Separate checks cover knee extension, the front rack and foot lift in Olympic lifts.
- The suspected Cable Incline Pushdown and Cable Lying Triceps Extension crossings cleared the sampled head mesh by more than 12 cm. The Reverse Machine Flyes lever length varied by less than 0.02 mm. Those paths and lever lengths were left unchanged.

The upper-arm screen flagged one of 415 upper-body clips after the changes, down from 29. Clock Push-Up turns the entire body during the jump. It rotates 23.3° in a quarter second, with a maximum arm roll of 4.7° per 25 ms. We retained that turn. The separate [arm and camera check](../../../tools/exercise-model/verify-arm-camera.mjs) covers 572 clips from the shared solver and 27 camera cases.

These frames come from the rebuilt app viewer. The clean shows the front rack, the snatch shows the return past the head, and the last three rows show the active hand or handle at peak contraction.

![Updated hang clean, snatch, kettlebell row, pushdown and preacher curl](updated.jpg)

## Baseline findings

### Olympic lifts

![Frames of the Snatch reset and Hang Clean recovery](olympic.png)

- **Bar through the head.** Scrub Snatch, Power Snatch and Split Snatch around 3.60 s, then Hang Snatch, Hang Snatch Below Knees and Muscle Snatch around 3.66 s. In each, head vertices come within 1 mm of the shaft axis. The [shaft radius](../../../tools/exercise-model/barbell.mjs#L22) is 14.25 mm. The [shared path](../../../tools/exercise-model/barbell-catalog-more.mjs#L62) lowers the bar as the torso hinges. Give the bar forward clearance before it drops past the face and check the pull as well as the reset.
- **Clean catch and recovery.** In Clean, Hang Clean and Power Clean, the elbows hang roughly 22 cm below the shoulders and only 4–6 cm forward. The bar looks held in a curl. At the 1.23 s catch, bring the elbows forward so the bar can rest on the shoulders. The [13 related lifts](../../../tools/exercise-model/barbell-catalog-more.mjs#L24) share hip heights for extension and recovery. Clean, Hang Clean and Snatch retain about 27° of knee bend even at their straightest. Calibrate standing height against the rig and check the 0.68 s drive and 1.81 s recovery separately.
- **Feet slide into the catch.** In Split Clean and Split Snatch, the front ankle travels about 38 cm at constant height. Squat Jerk moves each foot sideways 7.4 cm without lift. The [split](../../../tools/exercise-model/barbell-catalog-more.mjs#L69) and [jerk](../../../tools/exercise-model/barbell-catalog-more.mjs#L99) targets need separate takeoff, landing and recovery steps. Check that the feet stay planted between those events.

### Upper-body bar paths

The same clearance problem appears in four more demos. The middle frame in each row shows the closest sampled approach. The default camera can hide the overlap behind the head.

![High bench curl, Bradford press and behind-the-neck push press at three points in the rep](press.jpg)

| Exercise | Time | Head vertex to shaft axis |
| --- | --- | --- |
| [Lying High Bench Barbell Curl](../../../tools/exercise-model/supplemental-barbell.mjs#L269) | 1.16 s | 0.29 mm |
| [Standing Bradford Press and Bradford/Rocky Presses](../../../tools/exercise-model/barbell-catalog-more.mjs#L210) | 1.94 s | 0.26 mm |
| [Push Press Behind the Neck](../../../tools/exercise-model/barbell-catalog-more.mjs#L108) | 3.02 s | 12.65 mm |

Prioritize the curl and both Bradford presses. Check the curl arc with the head in its supported position. For presses, give the shaft enough vertical clearance before it travels across the crown. The behind-the-neck push press has a smaller overlap of about 1.6 mm.

### Upper-body motion and camera

The upper-body review screened 415 lifting and pulling clips and inspected 420 rendered frames across 84 exercises. The first three rows below show poses to review. The last two show how framing can hide the movement.

![Overhead raise, ring muscle-up, renegade row, kettlebell row and triceps pushdown](upper-body.jpg)

#### High priority

- **Upper-arm twist.** Standing Front Barbell Raise Over Head rolls the left upper arm about 35° in 50 ms ending at 1.25 s. Cable Incline Pushdown rolls it about 48° in 50 ms ending at 1.05 s. Inspect the shoulder contour in slow motion. The [arm solver](../../../tools/exercise-model/barbell-standing-more.mjs#L78) can choose an unstable rotation axis when the arm points nearly opposite its resting direction and no roll guide is supplied. Test an elbow-based guide through the full lift and return.
- **Grip and elbow posture.** In Muscle Up the elbows flare sideways during turnover and remain bent at the top. Check the [ring grip axes](../../../tools/exercise-model/final-apparatus.mjs#L509) on both sides. Ring Dips explicitly mirrors the axis and the standard Muscle Up passes the same direction to both grips. Also check the wrist during Kettlebell Halo and Rack Delivery before changing the shared wrist solver.
- **Support and range.** In [Alternating Renegade Row](../../../tools/exercise-model/kettlebell-catalog-more.mjs#L173), the supporting elbow stays bent about 70° while the toes sink below the floor. Solve the plank and kettlebell contacts together. [V-Bar Pullup](../../../tools/exercise-model/supplemental-bench.mjs#L150) starts with about 62° of elbow bend, cutting out the extended hang. [Elevated Cable Rows](../../../tools/exercise-model/supplemental-cable.mjs#L93) moves from about 53° to 89° of elbow bend.

The rotation screen divided each rep into 72 intervals and measured the change in world rotation about the upper arm’s long axis. **29 clips exceeded 20° in one interval.** Interval duration varies by clip. A broader screen flagged 135 clips for rapid rotation or proximity to the opposite of the resting direction. Treat these as review candidates. Proximity alone does not demonstrate a flip.

#### Camera and equipment

- **Hidden working hand.** At 1.44 s in One-Arm Kettlebell Row the torso hides the bell. At 1.62 s in Triceps Pushdown the hips hide the handle. [Camera scoring](../../../tools/exercise-model/viewer.mjs#L678) checks the chest, head, pelvis and shins and infers the working hand from dumbbell visibility. Score the active grip and implement at peak contraction, including kettlebells and cables. Check Preacher Curl and Leverage Shoulder Press for rear views that obscure the arms.
- **Cable routing.** Inspect Cable Incline Pushdown at setup and Cable Lying Triceps Extension at 1.62 s from the side. The cable appears to cross the face in the default view. Confirm clearance in 3D before changing the path. Compare the diagonal pull in Wide-Grip Lat Pulldown with the overhead pulley in the [behind-the-neck variant](../../../tools/exercise-model/cable-training.mjs#L242).
- **Machine geometry.** The [fixture renderer](../../../tools/exercise-model/machine-strength-fixtures.mjs#L58) scales segments to match moving endpoints. In Reverse Machine Flyes the levers tilt outward as the arms open. Check rigid lever lengths and pivot axes through the rep, and inspect Machine Preacher Curls for elbow contact with the pad.

### Floor contact

These side views plot the posed body vertices. The line marks floor height, orange marks penetration, and the number gives the lowest vertex at the indicated percentage of the rep. Equipment is omitted. Air Bike provides a near-contact comparison.

![Side views showing gaps below the torso and toes or fingers below the floor](floor.png)

| Exercise | Lowest body point across eight samples |
| --- | --- |
| Dead Bug, Jackknife Sit-Up | 45–54 mm above the floor |
| Lower Back Curl, Hug Knees to Chest, Hamstring Stretch | 48–57 mm above |
| Superman | 15 mm above at setup, 53 mm above during the hold |
| Alternating Renegade Row, Incline Bench Pull, Barbell Ab Rollout | Toes 54, 46 and 40 mm below, respectively |
| Lying Prone Quadriceps | Fingers 39 mm below |

The [Dead Bug setup](../../../tools/exercise-model/bodyweight-floor.mjs#L273) fixes pelvis height while the back floats. The [renegade row](../../../tools/exercise-model/kettlebell-catalog-more.mjs#L176) and [rollout](../../../tools/exercise-model/supplemental-barbell.mjs#L312) set ankle height and foot rotation independently. Solve for the intended support surface in each pose. A global downward offset would worsen the toe collisions, and moving the whole figure can break its grip on equipment.

### Individual poses

- **Weighted Sissy Squat** starts with about 53° of knee flexion and reaches 114° at the bottom. The [start pose](../../../tools/exercise-model/supplemental-accessories.mjs#L158) already looks halfway through the descent. Start tall before leaning back.
- **Russian Twist** shows spread fingers and bent elbows at center. The catalog calls for clasped hands and extended arms. The [pose](../../../tools/exercise-model/floor-core-next.mjs#L192) uses open hands and separate wrist targets. Give the hands a shared clasp and check both turns.

## How to reproduce

From `tools/exercise-model` with dependencies installed, run `node verify-visual-quality.mjs` and `node inspect-contacts.mjs`. For visual review use the [offline viewer](../../../apps/client/assets/exercise-animations.html), select the exercise and scrub its timeline.

The existing 40 Hz check passed all 876 clips. It checks major joint centers against the floor and tests selected ranges and contacts. It can miss a toe below an above-ground ankle, a floating torso, a smooth but incorrect pose or a bar intersecting the head. We screened the catalog numerically and visually sampled selected clips in the shipped viewer. This was not a frame-by-frame review of every exercise.

The [contact diagnostic](../../../tools/exercise-model/inspect-contacts.mjs) reports measurements and fails on lost support, floor penetration beyond tolerance or shaft overlap. It samples all body vertices at eighths of a rep for floor checks. For horizontal straight bars it measures vertices with Head as their first skinning joint against the shaft axis at 50 Hz. A distance below the radius demonstrates overlap. A larger sampled distance cannot rule out a collision between frames or vertices.
