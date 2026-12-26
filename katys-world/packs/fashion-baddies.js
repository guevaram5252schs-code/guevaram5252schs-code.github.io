/* Pack: Fashion & Baddies. Generic garments and accessories only (no logos, monograms or signature brand marks). 100% original. */
StudioPacks.register({ id: "fashion-baddies", title: "Fashion & Baddies", emoji: "👗", audience: "teen", pages: [
  { id: "streetwear-glam", title: "Streetwear Glam", draw: function (d) {
    d.curve([330, 160, 420, 120, 604, 120, 694, 160, 800, 230, 860, 440, 800, 460, 740, 300, 730, 560, 294, 560, 284, 300, 224, 460, 164, 440, 224, 230], true);
    d.path("M420 125 C430 240 594 240 604 125"); d.line(470, 205, 460, 300); d.line(554, 205, 564, 300); d.circle(460, 308, 9); d.circle(564, 308, 9);
    d.path("M380 430 L644 430 L620 540 L404 540 Z"); d.line(512, 430, 512, 540);
    d.rect(300, 560, 424, 40, 12);
    d.path("M310 600 L700 600 L720 960 L560 960 L512 700 L464 960 L304 960 Z"); d.rect(330, 700, 90, 80, 10); d.rect(604, 700, 90, 80, 10);
    d.curve([90, 860, 110, 800, 200, 790, 240, 840, 250, 900, 80, 910], true); d.line(110, 860, 230, 860); d.circle(150, 830, 8); d.circle(190, 830, 8);
    d.curve([790, 860, 810, 800, 900, 790, 940, 840, 950, 900, 780, 910], true); d.line(810, 860, 930, 860); d.circle(850, 830, 8); d.circle(890, 830, 8);
    d.path("M110 240 L140 130 L260 130 L290 240 Z"); d.ellipse(200, 245, 130, 26);
    d.sparkle(900, 150, 26); d.sparkle(860, 620, 18); d.star(120, 560, 26, 11);
  } },
  { id: "runway-gown", title: "Runway Evening Gown", draw: function (d) {
    d.path("M120 40 L60 400"); d.path("M904 40 L964 400"); d.path("M260 40 L230 260"); d.path("M764 40 L794 260");
    d.circle(512, 150, 50); d.line(512, 200, 512, 230);
    d.curve([440, 240, 512, 225, 584, 240, 600, 330, 560, 430, 464, 430, 424, 330], true);
    d.path("M440 245 Q512 300 584 245"); d.line(445, 260, 400, 420); d.line(579, 260, 624, 420);
    d.path("M464 430 C400 600 300 800 200 960 L824 960 C724 800 624 600 560 430 Z");
    d.open([480, 470, 420, 700, 340, 960]); d.open([512, 450, 512, 960]); d.open([544, 470, 610, 700, 690, 960]);
    d.path("M300 840 Q512 900 724 840");
    d.sparkle(250, 520, 30); d.sparkle(780, 520, 30); d.star(512, 340, 22, 9); d.sparkle(150, 700, 20); d.sparkle(880, 720, 20);
    d.ellipse(512, 980, 380, 14);
  } },
  { id: "accessories-flatlay", title: "Studio Accessories Flat-Lay", draw: function (d) {
    d.rect(100, 200, 330, 250, 40); d.path("M180 200 C180 90 350 90 350 200"); d.path("M100 290 L430 290"); d.rect(240, 270, 50, 44, 10);
    d.circle(640, 180, 90); d.circle(840, 180, 90); d.path("M730 175 Q740 150 750 175"); d.line(550, 160, 500, 140); d.line(930, 160, 980, 140);
    d.path("M560 560 L700 560 L740 460 L800 430 L840 470 L800 520 L800 700 L770 700 L760 580 L590 600 Z");
    d.rect(140, 560, 70, 160, 14); d.rect(150, 500, 50, 60, 10); d.path("M150 500 L160 450 L200 470 L200 500");
    d.rect(300, 520, 140, 200, 30); d.rect(340, 470, 60, 50, 10); d.circle(370, 620, 40);
    d.path("M560 800 Q760 950 940 790"); [600, 660, 720, 780, 840, 900].forEach(function (x, i) { d.circle(x, 830 + Math.sin(i / 5 * Math.PI) * 60, 18); });
    d.circle(150, 830, 34); d.drop(150, 900, 30); d.circle(300, 830, 34); d.drop(300, 900, 30);
    d.sparkle(500, 380, 22); d.heart(470, 860, 30);
  } },
  { id: "festival-jacket", title: "Festival Chic Jacket", draw: function (d) {
    d.path("M380 120 L512 190 L644 120 L800 180 L880 520 L800 540 L740 320 L740 640 L284 640 L284 320 L224 540 L144 520 L224 180 Z");
    d.path("M380 120 L470 330 L512 190 L554 330 L644 120"); d.line(512, 330, 512, 640);
    for (var i = 0; i < 9; i++) { d.line(300 + i * 52, 640, 290 + i * 52, 740); }
    for (var j = 0; j < 4; j++) { d.line(155 + j * 20, 525, 145 + j * 20, 600); d.line(800 + j * 20, 540, 810 + j * 20, 610); }
    d.star(380, 450, 44, 20); d.heart(640, 440, 40); d.flower(620, 560, 36, 6); d.circle(370, 570, 30); d.circle(370, 570, 12);
    d.flower(140, 840, 56, 8); d.flower(300, 900, 44, 7); d.flower(860, 860, 60, 8); d.flower(720, 920, 40, 6);
    d.path("M470 780 L470 940 L560 940 L560 900 L510 890 L510 780 Z"); d.path("M580 780 L580 940 L670 940 L670 900 L620 890 L620 780 Z");
    d.sparkle(130, 150, 22); d.sparkle(900, 150, 22);
  } },
  { id: "vintage-sunnies", title: "Vintage Sunnies & Bag", draw: function (d) {
    d.path("M150 220 C150 140 280 120 400 160 C450 200 430 300 340 320 C230 340 150 300 150 220 Z");
    d.path("M874 220 C874 140 744 120 624 160 C574 200 594 300 684 320 C794 340 874 300 874 220 Z");
    d.path("M430 190 Q512 150 594 190"); d.line(150, 210, 90, 190); d.line(874, 210, 934, 190); d.open([200, 200, 260, 170]); d.open([680, 170, 740, 200]);
    d.rect(300, 520, 424, 330, 50); d.path("M380 520 C380 400 644 400 644 520"); d.path("M300 620 Q512 700 724 620");
    for (var i = 0; i < 6; i++) d.arc(345 + i * 67, 850, 33, 0, 180);
    d.rect(482, 600, 60, 50, 12);
    d.path("M80 420 C160 380 220 470 300 430 L300 470 C220 510 160 420 80 460 Z"); d.path("M724 430 C804 470 864 380 944 420 L944 460 C864 420 804 510 724 470 Z");
    [120, 190, 260, 330, 400, 470, 540, 610, 680, 750, 820, 890].forEach(function (x, k) { d.circle(x, 950 - Math.sin(k / 11 * Math.PI) * 30, 16); });
    d.sparkle(512, 300, 26); d.heart(900, 640, 34); d.star(120, 640, 30, 13);
  } }
] });
