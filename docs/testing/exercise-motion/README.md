# 3D exercise motion review

Reviewed master `54a236f6` on 28 December 2026. Start with the shared Olympic lift sequence and floor contacts. Both produce visible errors across multiple demos even though the catalog geometry check passes.

## Olympic lifts

![Frames of the Snatch reset and Hang Clean recovery](olympic.png)

- **Bar through the head.** Scrub Snatch, Power Snatch and Split Snatch around 3.60 s, then Hang Snatch, Hang Snatch Below Knees and Muscle Snatch around 3.66 s. In each, head vertices come within 1 mm of the shaft axis. The [shaft radius](../../../tools/exercise-model/barbell.mjs#L22) is 14.25 mm. The [shared path](../../../tools/exercise-model/barbell-catalog-more.mjs#L62) lowers the bar as the torso hinges. Give the bar forward clearance before it drops past the face and check the pull as well as the reset.
- **Clean catch and recovery.** In Clean, Hang Clean and Power Clean, the elbows hang roughly 22 cm below the shoulders and only 4–6 cm forward. The bar looks held in a curl. At the 1.23 s catch, bring the elbows forward so the bar can rest on the shoulders. The [13 related lifts](../../../tools/exercise-model/barbell-catalog-more.mjs#L24) share hip heights for extension and recovery. Clean, Hang Clean and Snatch retain about 27° of knee bend even at their straightest. Calibrate standing height against the rig and check the 0.68 s drive and 1.81 s recovery separately.
- **Feet slide into the catch.** In Split Clean and Split Snatch, the front ankle travels about 38 cm at constant height. Squat Jerk moves each foot sideways 7.4 cm without lift. The [split](../../../tools/exercise-model/barbell-catalog-more.mjs#L69) and [jerk](../../../tools/exercise-model/barbell-catalog-more.mjs#L99) targets need separate takeoff, landing and recovery steps. Check that the feet stay planted between those events.

## Upper-body bar paths

The same clearance problem appears in four more demos. The middle frame in each row shows the closest sampled approach. The default camera can hide the overlap behind the head.

![High bench curl, Bradford press and behind-the-neck push press at three points in the rep](press.jpg)

| Exercise | Time | Head vertex to shaft axis |
| --- | --- | --- |
| [Lying High Bench Barbell Curl](../../../tools/exercise-model/supplemental-barbell.mjs#L269) | 1.16 s | 0.29 mm |
| [Standing Bradford Press and Bradford/Rocky Presses](../../../tools/exercise-model/barbell-catalog-more.mjs#L210) | 1.94 s | 0.26 mm |
| [Push Press Behind the Neck](../../../tools/exercise-model/barbell-catalog-more.mjs#L108) | 3.02 s | 12.65 mm |

Prioritize the curl and both Bradford presses. Check the curl arc with the head in its supported position. For presses, give the shaft enough vertical clearance before it travels across the crown. The behind-the-neck push press has a smaller overlap of about 1.6 mm.

## Floor contact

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

## Individual poses

- **Weighted Sissy Squat** starts with about 53° of knee flexion and reaches 114° at the bottom. The [start pose](../../../tools/exercise-model/supplemental-accessories.mjs#L158) already looks halfway through the descent. Start tall before leaning back.
- **Russian Twist** shows spread fingers and bent elbows at center. The catalog calls for clasped hands and extended arms. The [pose](../../../tools/exercise-model/floor-core-next.mjs#L192) uses open hands and separate wrist targets. Give the hands a shared clasp and check both turns.

## How to reproduce

From `tools/exercise-model` with dependencies installed, run `node verify-visual-quality.mjs` and `node inspect-contacts.mjs`. For visual review use the [offline viewer](../../../apps/client/assets/exercise-animations.html), select the exercise and scrub its timeline.

The existing 40 Hz check passed all 876 clips. It checks major joint centers against the floor and tests selected ranges and contacts. It can miss a toe below an above-ground ankle, a floating torso, a smooth but incorrect pose or a bar intersecting the head. We screened the catalog numerically and visually sampled selected clips in the shipped viewer. This was not a frame-by-frame review of every exercise.

The [contact diagnostic](../../../tools/exercise-model/inspect-contacts.mjs) reports measurements for selected clips without changing the existing pass criteria. It samples all body vertices at eighths of a rep for floor checks. For horizontal straight bars it measures vertices with Head as their first skinning joint against the shaft axis at 50 Hz. A distance below the radius demonstrates overlap. A larger sampled distance cannot rule out a collision between frames or vertices.
