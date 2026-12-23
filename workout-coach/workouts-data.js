/* health-28day-plan.js — Workout Coach 28-day cycle data (final plan from Health).
 * Drop-in replacement for workouts-data.js: same IIFE, same window.WORKOUT_DATA shape
 * (CYCLE_DAYS[], STRETCH_POOL[], COOLDOWN_COUNT, COOLDOWN_START, HINGE_WEEKDAYS, TIMING).
 * Source: Sir's 28-Day Workout Cycle (private CYCLE.md), equipment = one kettlebell + bodyweight.
 * Schedule: 3:00 to 3:40 PM CT block, after the 1 to 2 PM first meal (fed, not fasted;
 *   eating window 1 to 11 PM CT). Hinge Health by calendar weekday Mon/Wed/Fri (HINGE_WEEKDAYS).
 *   Pre-Shift / Post-Shift Hoops shooting counts as training (logged with the app's Hoops chips).
 * Cool-down rule: static, low-effort floor/seated/breathing stretches ONLY. No active yoga poses
 *   (Sir's 12/21 feedback). Yoga-flow days use each day's static no-video floor holds.
 * Short on time or slept badly: pick 2 Rounds + cool-down (about 20 min). Week 4 deload days
 *   are written as 2 rounds.
 * Stop anything that hurts; Hinge's guidance comes first. General wellness only, not medical advice.
 */
(function (root) {
  "use strict";

  var B = {
    full:  { block: "Full-Body Strength",             focus: "Kettlebell and bodyweight, whole body" },
    cond:  { block: "Conditioning Circuit",           focus: "Steady pace, kettlebell and bodyweight" },
    lower: { block: "Lower-Body Strength",            focus: "Quads, glutes, hamstrings" },
    upper: { block: "Upper-Body Strength",            focus: "Chest, shoulders, back, arms, core" },
    yoga:  { block: "Yoga Flow (Gentle Floor Holds)", focus: "Easy static holds and breathing" },
    mob:   { block: "Mobility + Walk",                focus: "Easy movement, gentle stretching, easy walk" }
  };

  // [blockKey, title, effort/time, warm-up, rounds note, [[name, detail], ...], then-note]
  var PLAN = [
    ["full", "KB Full-Body Intro (light)", "Week 1 Base, RPE 6, about 30 min", "Warm-up 5 min: cat-cow x8, world's greatest stretch x3/side, hip hinge drill x10, KB halo x5 each way", "3 rounds, rest 60 to 90 sec", [
      ["Goblet Squat", "x8"], ["KB Deadlift", "x10"], ["1-Arm KB Row", "x8/side"],
      ["Push-Ups", "x6 to 10 (hands on a bench or couch is fine)"], ["Plank", "20 to 30 sec"]],
      "Option: Kettlebell 300 finish (horned squat, clean-to-press, L-sit toe reach, explosive deadlift), sets of 10, stop at RPE 7"],
    ["cond", "Fat-Burn Circuit", "Week 1 Base, RPE 6 to 7, about 40 min incl. Hinge", "Warm-up: Hinge Health session on calendar Mon/Wed/Fri, then 1 min marching or jumping jacks", "3 rounds, 30 sec on / 30 sec off, 1 min rest between rounds (about 17 min)", [
      ["KB Two-Hand Swing", "30 sec"], ["Bodyweight Squat", "30 sec"], ["Mountain Climbers", "30 sec (slow is fine)"],
      ["Alternating Reverse Lunge", "30 sec"], ["High Knees or Fast March", "30 sec"]], ""],
    ["lower", "KB Strength: Lower", "Week 1 Base, RPE 6 to 7, about 35 min", "Warm-up 5 min: hip circles x10/way, bodyweight squat x10, glute bridge x10, light KB deadlift x5", "Rest 75 sec between sets", [
      ["Goblet Squat", "3x8"], ["KB Deadlift", "3x10"], ["Reverse Lunge", "2x6/side (bodyweight or goblet)"],
      ["Glute Bridge", "2x12"], ["Side Plank", "2x20 sec/side"]], ""],
    ["upper", "KB/Bodyweight Upper", "Week 1 Base, RPE 6 to 7, about 40 min incl. Hinge", "Warm-up: Hinge Health session on calendar Mon/Wed/Fri, arm circles x10/way, KB halo x5/way", "Rest 60 to 90 sec between sets", [
      ["Push-Ups", "3x6 to 10 (incline OK)"], ["1-Arm KB Row", "3x8/side"], ["Half-Kneeling KB Press", "3x5/side"],
      ["KB Pullover (lying on floor)", "2x10"], ["Dead Bug", "2x6/side"]], ""],
    ["yoga", "Yoga Flow", "Week 1 Base, easy, about 25 to 30 min", "No-video floor version: static holds only", "Move through each hold once, slowly", [
      ["Low Lunge", "45 sec/side"], ["Pigeon (or Figure-4)", "45 sec/side"], ["Supine Twist", "both sides"],
      ["Lying Still, Slow Breathing", "2 min"]], "Then: 5 to 10 min easy walk"],
    ["cond", "Conditioning: Swings + Walk", "Week 1 Base, RPE 7, about 35 min", "Warm-up 5 min: hip hinge drill x10, KB deadlift x10, bodyweight squat x10, light swings x10", "EMOM 12 min (start each new minute on the clock)", [
      ["KB Swings (odd minutes)", "x10"], ["Push-Ups + Squats (even minutes)", "5 push-ups + 5 squats"],
      ["Brisk Walk", "10 to 15 min (outside or treadmill)"]], ""],
    ["mob", "Mobility + Walk", "Week 1 Base, easy, about 40 min", "Hinge Health session on calendar Mon/Wed/Fri (10 to 15 min)", "Easy pace", [
      ["Static Recovery Holds", "12 gentle floor holds, 30 sec each, both sides"], ["Easy Walk", "15 to 20 min (you can still talk)"],
      ["Slow Nose Breathing, Lying Down", "2 min"]], ""],

    ["full", "KB Full-Body Strength", "Week 2 Volume, RPE 7, about 35 min", "Warm-up 5 min: KB halo x5/way, cat-cow x8, goblet squat hold 20 sec, hip hinge x10", "4 rounds, rest 60 to 90 sec between rounds", [
      ["Goblet Squat", "x10"], ["Single-Leg RDL", "x6/side (bodyweight or light bell)"], ["1-Arm KB Row", "x10/side"],
      ["Push-Ups", "x8 to 12"], ["Suitcase Carry", "30 sec/side"]], ""],
    ["cond", "KB + Bodyweight AMRAP", "Week 2 Volume, RPE 7, about 40 min incl. Hinge", "Warm-up: Hinge Health session on calendar Mon/Wed/Fri, 2 min march, jacks, and arm swings", "16 min, as many rounds as you can at a steady pace; rest whenever you need to", [
      ["KB Swings", "x10"], ["Goblet Squats", "x8"], ["Push-Ups", "x6"],
      ["Alternating Reverse Lunges", "x10"], ["Mountain Climbers", "x20 total"]], ""],
    ["lower", "KB Strength: Lower", "Week 2 Volume, RPE 7, about 35 min", "Warm-up 5 min: leg swings x10/side, lateral lunge x5/side, glute bridge x10, light deadlift x8", "Rest 60 to 75 sec between sets", [
      ["KB Sumo Deadlift", "4x10"], ["Goblet Squat", "4x8 (3 sec down)"], ["Goblet Split Squat", "3x8/side"],
      ["KB Swing", "3x12"], ["Dead Bug or Hollow Hold", "3x20 sec"]], ""],
    ["upper", "KB/Bodyweight Upper", "Week 2 Volume, RPE 7, about 40 min incl. Hinge", "Warm-up: Hinge Health session on calendar Mon/Wed/Fri, reverse arm swings x15 (squeeze shoulder blades), KB halo x5/way", "Rest 60 sec between sets", [
      ["1-Arm KB Floor Press", "3x8/side"], ["Two-Hand Bent-Over KB Row", "4x10"], ["Push-Ups", "3 sets, stop 2 reps before failure"],
      ["KB Halo", "3x6/way"], ["Bird Dog", "2x8/side"]], ""],
    ["yoga", "Yoga Flow", "Week 2 Volume, easy-moderate, about 25 to 30 min", "No-video floor version: static holds only", "Move through each hold once, slowly", [
      ["Chair Pose Hold", "5 breaths"], ["Crescent Lunge Hold", "5 breaths/side"], ["Bridge Hold", "x3, 5 breaths each"],
      ["Seated Forward Fold", "1 min"], ["Lying Still, Slow Breathing", "2 min"]], "Then: 5 to 10 min easy walk"],
    ["cond", "Conditioning: 40/20 Intervals + Walk", "Week 2 Volume, RPE 7, about 35 min", "Warm-up 5 min: jumping jacks or march 1 min, inchworm x5, bodyweight squat x10, light swings x10", "3 rounds, 40 sec on / 20 sec off, 1 min rest between rounds (about 15 min)", [
      ["KB Swing", "40 sec"], ["Burpee Step-Back (no jump)", "40 sec"], ["Skater Steps", "40 sec"],
      ["KB High Pull (two hands)", "40 sec"], ["Plank", "40 sec"], ["Brisk Walk", "10 to 15 min"]], ""],
    ["mob", "Mobility + Walk", "Week 2 Volume, easy, about 45 min", "Hinge Health session on calendar Mon/Wed/Fri (10 to 15 min)", "Easy pace", [
      ["Gentle Mobility Flow", "about 20 min, easy joint mobility"], ["Easy Walk", "15 min (or split across shift breaks)"],
      ["Child's Pose", "1 min"], ["Supine Twist", "1 min"]], ""],

    ["full", "KB Full-Body Strength", "Week 3 Intensity, RPE 7 to 8, about 35 min", "Warm-up 5 min: KB halo x5/way, hip hinge x10, goblet squat hold and pry 30 sec, light clean x5/side", "Rest 45 to 60 sec between sets; never above RPE 8", [
      ["KB Clean + Press", "4x5/side"], ["Goblet Squat", "4x8 (3 sec down, 2 sec pause)"], ["1-Arm KB Row", "3x10/side (2 sec squeeze at top)"],
      ["Push-Ups", "3 sets, 3 sec lowering"], ["Suitcase Carry", "3x40 sec/side"]], ""],
    ["cond", "Swing EMOM + Finisher", "Week 3 Intensity, RPE 7 to 8, about 40 min incl. Hinge", "Warm-up: Hinge Health session on calendar Mon/Wed/Fri, KB deadlift x10, light swings x10", "EMOM 14 min; never above RPE 8", [
      ["KB Swings (odd minutes)", "12 to 15"], ["Goblet Squats + Push-Ups (even minutes)", "8 goblet squats + 6 push-ups"],
      ["Finisher: Mountain Climbers", "3 x 30 sec, 30 sec rest"]], ""],
    ["lower", "KB Strength: Lower", "Week 3 Intensity, RPE 7 to 8, about 35 min", "Warm-up 5 min: leg swings x10/side, cossack shift x5/side (shallow), glute bridge x10, light swings x10", "Rest 45 to 60 sec between sets; never above RPE 8", [
      ["Goblet Squat", "4x6 (3 sec down, 1 sec pause)"], ["KB Single-Leg RDL", "3x8/side"], ["Goblet Reverse Lunge", "3x8/side"],
      ["KB Swing", "4x15"], ["Side Plank with Reach", "3x25 sec/side"]], ""],
    ["upper", "KB/Bodyweight Upper", "Week 3 Intensity, RPE 7 to 8, about 45 min incl. Hinge", "Warm-up: Hinge Health session on calendar Mon/Wed/Fri, arm circles x10/way, KB halo x5/way", "Rest 45 to 60 sec between sets; never above RPE 8", [
      ["Half-Kneeling KB Press", "4x6/side (3 sec down)"], ["1-Arm KB Row", "4x8/side (3 sec down)"],
      ["Tempo Push-Ups", "4 sets (3 sec down, 1 sec pause), stop 2 reps short"], ["KB Floor Press", "3x10/side"],
      ["Half Turkish Get-Up", "3x2/side, light and slow (learn the get-up first)"]], ""],
    ["yoga", "Gentle Floor Flow", "Week 3 Intensity, moderate, about 30 to 35 min", "No-video floor version: static holds only", "Move through each hold once, slowly", [
      ["Chair Pose Twist Hold", "5 breaths/side"], ["Plank Hold", "30 sec"], ["Side Plank Hold", "20 sec/side"],
      ["Boat Pose Hold", "3 x 5 breaths"], ["Pigeon", "1 min/side"], ["Lying Still, Slow Breathing", "2 min"]], ""],
    ["cond", "Kettlebell 300 (full)", "Week 3 Intensity, RPE 7 to 8, about 30 min", "Warm-up: mobility warm-up (ankles, knees, hips, arms, neck), about 7 min", "20 min AMRAP; break reps into sets of 10; scale to 25 each if needed; never above RPE 8", [
      ["KB Swings", "50 total"], ["Offset Push-Ups", "50 total"], ["Horned Squats", "50 total"],
      ["Clean-to-Press", "50 total (25/side)"], ["L-Sit Toe Reaches", "50 total"], ["Explosive Deadlifts", "50 total"]],
      "Write down your total reps. Optional: 10 min easy walk"],
    ["mob", "Mobility + Walk", "Week 3 Intensity, easy, about 45 min", "Hinge Health session on calendar Mon/Wed/Fri (10 to 15 min)", "Easy pace", [
      ["Gentle Morning Mobility", "about 22 min, easy stretching and joint mobility"], ["Easy Walk", "10 to 15 min"],
      ["Slow Nose Breathing", "2 min"]], ""],

    ["full", "KB Technique + Light Full-Body", "Week 4 Deload, RPE 5 to 6, about 30 min", "Warm-up 5 min: cat-cow x8, KB halo x5/way, hip hinge x10", "2 rounds, rest 60 sec", [
      ["KB Deadlift", "x8"], ["Goblet Squat", "x6"], ["1-Arm KB Row", "x6/side"], ["Push-Ups", "x6"],
      ["Swing Practice", "5 min: sets of 5 to 8 perfect swings, full rest"]], ""],
    ["cond", "Easy Circuit + Walk", "Week 4 Deload, RPE 5 to 6, about 35 min incl. Hinge", "Warm-up: Hinge Health session on calendar Mon/Wed/Fri", "2 rounds, 30 sec on / 30 sec off", [
      ["March or Easy Jacks", "30 sec"], ["Bodyweight Squat", "30 sec"], ["Incline Mountain Climbers (hands on couch)", "30 sec"],
      ["Glute Bridge", "30 sec"], ["Plank", "30 sec"], ["Easy Walk", "10 min"]], ""],
    ["lower", "Light Lower + Long Hip Stretch", "Week 4 Deload, RPE 5 to 6, about 35 min", "Warm-up 3 min: hip circles x10/way, bodyweight squat x10", "2 sets each, rest 60 sec", [
      ["Goblet Squat", "x8"], ["KB Deadlift", "x8"], ["Bodyweight Reverse Lunge", "x5/side"],
      ["Glute Bridge March", "x8/side"], ["Bird Dog", "x6/side"]], ""],
    ["upper", "Light Upper", "Week 4 Deload, RPE 5 to 6, about 35 min incl. Hinge", "Warm-up: Hinge Health session on calendar Mon/Wed/Fri", "2 sets each, rest 60 sec", [
      ["Push-Ups", "x8 (easy)"], ["1-Arm KB Row", "x8/side"], ["Half-Kneeling KB Press", "x5/side"],
      ["KB Halo", "x5/way"], ["Dead Bug", "x6/side"]], ""],
    ["yoga", "Yoga Flow (easy pace)", "Week 4 Deload, easy, about 25 min", "No-video floor version: static holds only", "Move through each hold once, slowly", [
      ["Low Lunge", "45 sec/side"], ["Bridge Hold", "x3"], ["Reclined Pigeon", "1 min/side"],
      ["Lying Still, Slow Breathing", "2 min"]], ""],
    ["cond", "Walk Intervals + Swing Practice", "Week 4 Deload, RPE 5 to 6, about 40 min", "Warm-up: 5 min easy walk", "Easy pace", [
      ["Walk Intervals", "25 min: repeat 3 min easy / 1 min brisk"], ["Swing Practice", "5 sets of 8, full rest between"]],
      "Cycle ends tomorrow: think about what to change (Day 28 review)"],
    ["mob", "Mobility + Walk + Cycle Review", "Week 4 Deload, easy, about 45 min", "Hinge Health session on calendar Mon/Wed/Fri (10 to 15 min)", "Easy pace", [
      ["Gentle Mobility and Stretching", "about 20 min, easy pace"], ["Easy Walk", "15 min"],
      ["Lying Still, Slow Breathing", "2 min"]],
      "Cycle review: bell too light, about right, or too heavy? More or less yoga? More conditioning or strength? Any move that bugged you, or anything Hinge or your clinician said to avoid? Does the 3:00 to 3:40 PM workout fit?"]
  ];

  var SHORT = "Short on time: 2 rounds + cool-down";

  var CYCLE_DAYS = PLAN.map(function (p, i) {
    var d = i + 1;
    var b = B[p[0]];
    var focus = [p[2], p[4], p[3], p[6], SHORT].filter(Boolean).join(" · ");
    return {
      day: d,
      week: Math.ceil(d / 7),
      block: b.block,
      title: p[1],
      focus: focus,
      restDay: false,
      placeholder: false,
      exercises: p[5].map(function (e, j) { return { id: "d" + d + "e" + (j + 1), name: e[0], detail: e[1] }; })
    };
  });

  // Gentle-stretch pool: static, low-effort floor / seated / breathing stretches only.
  var STRETCH_POOL = [
    { id: "s1",  name: "Seated Hamstring Reach",        cue: "Sit tall, one leg long, hinge forward gently. Breathe.", seconds: 45 },
    { id: "s2",  name: "Supine Knee-to-Chest",          cue: "Lie on your back and draw one knee in softly. Switch sides.", seconds: 45 },
    { id: "s3",  name: "Doorway Chest Opener",          cue: "Forearms on the doorway, step through slightly. Easy breath.", seconds: 40 },
    { id: "s4",  name: "Seated Figure-4 Hip Stretch",   cue: "Seated, ankle on opposite knee, lean forward a little.", seconds: 45 },
    { id: "s5",  name: "Box Breathing",                 cue: "In for 4, hold 4, out for 4, hold 4. Slow and easy.", seconds: 60 },
    { id: "s6",  name: "Supine Gentle Twist",           cue: "On your back, let both knees fall softly to one side.", seconds: 40 },
    { id: "s7",  name: "Seated Neck Side Stretch",      cue: "Sit tall, tilt ear toward shoulder gently. Switch sides.", seconds: 30 },
    { id: "s8",  name: "Standing Calf Stretch at a Wall", cue: "Hands on a wall, one foot back, heel down, gentle lean forward. Switch sides.", seconds: 40 },
    { id: "s9",  name: "Child's Pose",                  cue: "Kneel, sit hips back to heels, arms long on the floor. Breathe slowly.", seconds: 45 },
    { id: "s10", name: "Butterfly Stretch",             cue: "Seated, soles of feet together, knees relaxed out. Sit tall.", seconds: 45 },
    { id: "s11", name: "Lying Quad Stretch",            cue: "On your side, draw the top heel gently toward your glutes.", seconds: 40 },
    { id: "s12", name: "Shoulder Rolls",                cue: "Sit or lie relaxed, roll shoulders slowly back and down.", seconds: 30 }
  ];

  root.WORKOUT_DATA = {
    version: "health-final-2026-12-23",
    placeholderNote: "28-day kettlebell & bodyweight plan · Mon/Wed/Fri Hinge Health",
    planDetails: "Sir's 28-day cycle: Week 1 base, Week 2 volume, Week 3 intensity, Week 4 deload. 3:00 to 3:40 PM CT, after the first meal. Hinge Health on calendar Mon/Wed/Fri. Pre-shift and post-shift hoops count as training. Short on time: 2 rounds + cool-down. Cool-downs are gentle static stretches only. Stop anything that hurts; Hinge's guidance comes first. General wellness only, not medical advice.",
    CYCLE_DAYS: CYCLE_DAYS,
    STRETCH_POOL: STRETCH_POOL,
    COOLDOWN_COUNT: 3,
    COOLDOWN_START: [0, 2, 4],
    HINGE_WEEKDAYS: [1, 3, 5],
    TIMING: { workSec: 40, restSec: 20, defaultRounds: 3 }
  };
})(window);
