/**
 * 墨見立 SUMI-MITATE — Curated Minimal-Stroke Sample Artworks ("見立てお手本")
 * & Creative Inspiration Nudges for Casual / Non-Artist Players.
 */
(function (exports) {
  'use strict';

  // タイトル画面ライブデモ専用：黒墨→紅しぶき→花鳥画の筆致で「紅の鳥」が完成する実シード作品
  const TITLE_DEMO_ARTWORK = {
    id: 'sample_crimson_bird_demo',
    title: '紅の鳥',
    subtitle: '黒墨と紅しぶきの羽に、冠羽・嘴・瞳・尾羽・古梅と金泥を添えて花鳥画へ昇華する',
    seed: 318421,
    rotation: 0,
    pinkSplashed: true,
    splatOpts: { power: 2, dir: 1 },
    stampText: '見立',
    stampStyle: 'shubun',
    signaturePos: 'right',
    quizAuthorHint: '紅の翼を持つ生き物',
    strokes: [
      // 1. Sharp upper beak protruding cleanly beyond the crimson head splash
      {
        tool: 'sumi',
        size: 6,
        points: [
          { x: 676, y: 244, w: 10.5 },
          { x: 742, y: 256, w: 6.8 },
          { x: 800, y: 270, w: 2.0 }
        ]
      },
      // 2. Lower beak closing cleanly into a crisp bird profile
      {
        tool: 'sumi',
        size: 6,
        points: [
          { x: 792, y: 272, w: 2.0 },
          { x: 734, y: 285, w: 6.2 },
          { x: 672, y: 289, w: 8.8 }
        ]
      },
      // 3. Crisp white eye sclera carving into the dark head
      {
        tool: 'white',
        size: 13,
        points: [
          { x: 634, y: 255, w: 14.5 },
          { x: 645, y: 255, w: 14.5 }
        ]
      },
      // 4. Deep sumi pupil
      {
        tool: 'sumi',
        size: 3,
        points: [
          { x: 642, y: 255, w: 6.2 },
          { x: 646, y: 255, w: 6.2 }
        ]
      },
      // 5. Tiny white catchlight glint giving the eye life
      {
        tool: 'white',
        size: 3,
        points: [
          { x: 640, y: 252, w: 2.6 },
          { x: 641, y: 252, w: 2.6 }
        ]
      },
      // 6. Graceful sweeping head crest wisp 1 (冠羽)
      {
        tool: 'sumi',
        size: 6,
        points: [
          { x: 608, y: 214, w: 7.5 },
          { x: 572, y: 186, w: 5.2 },
          { x: 526, y: 170, w: 2.0 }
        ]
      },
      // 7. Delicate crown wisp 2
      {
        tool: 'sumi',
        size: 6,
        points: [
          { x: 626, y: 208, w: 6.0 },
          { x: 598, y: 176, w: 3.8 },
          { x: 562, y: 158, w: 1.6 }
        ]
      },
      // 8. Soft usuzumi (pale wash) throat-to-belly contour giving sculptural volume
      {
        tool: 'usuzumi',
        size: 26,
        points: [
          { x: 648, y: 316, w: 24 },
          { x: 602, y: 392, w: 28 },
          { x: 534, y: 452, w: 26 },
          { x: 454, y: 472, w: 20 }
        ]
      },
      // 9. Soft usuzumi undertone beneath tail plumage for depth
      {
        tool: 'usuzumi',
        size: 13,
        points: [
          { x: 416, y: 472, w: 18 },
          { x: 310, y: 562, w: 15 },
          { x: 184, y: 656, w: 9 }
        ]
      },
      // 10. Primary sweeping sumi tail plume curving with calligraphy taper
      {
        tool: 'sumi',
        size: 13,
        points: [
          { x: 432, y: 468, w: 16.5 },
          { x: 342, y: 560, w: 13 },
          { x: 224, y: 652, w: 7.5 },
          { x: 128, y: 712, w: 2.2 }
        ]
      },
      // 11. Secondary mid tail plume fanning out
      {
        tool: 'sumi',
        size: 13,
        points: [
          { x: 394, y: 464, w: 13 },
          { x: 288, y: 548, w: 9.2 },
          { x: 166, y: 626, w: 3.2 },
          { x: 112, y: 656, w: 1.8 }
        ]
      },
      // 12. Upper fine tail accent feather
      {
        tool: 'sumi',
        size: 6,
        points: [
          { x: 368, y: 452, w: 8.5 },
          { x: 268, y: 516, w: 5.4 },
          { x: 176, y: 564, w: 2.0 }
        ]
      },
      // 13. Feathered thigh tufts connecting belly smoothly to legs
      {
        tool: 'sumi',
        size: 13,
        points: [
          { x: 460, y: 466, w: 12 },
          { x: 474, y: 492, w: 8.5 }
        ]
      },
      {
        tool: 'sumi',
        size: 13,
        points: [
          { x: 520, y: 448, w: 12 },
          { x: 528, y: 474, w: 8.5 }
        ]
      },
      // 14. Lifelike bent left bird leg & gripping talons
      {
        tool: 'sumi',
        size: 6,
        points: [
          { x: 472, y: 486, w: 6.4 },
          { x: 446, y: 546, w: 4.8 },
          { x: 462, y: 608, w: 4.2 }
        ]
      },
      {
        tool: 'sumi',
        size: 6,
        points: [
          { x: 438, y: 614, w: 3.6 },
          { x: 462, y: 608, w: 4.6 },
          { x: 486, y: 606, w: 3.2 },
          { x: 476, y: 620, w: 2.6 }
        ]
      },
      // 15. Lifelike bent right bird leg & gripping talons
      {
        tool: 'sumi',
        size: 6,
        points: [
          { x: 526, y: 466, w: 6.4 },
          { x: 506, y: 530, w: 4.8 },
          { x: 528, y: 595, w: 4.2 }
        ]
      },
      {
        tool: 'sumi',
        size: 6,
        points: [
          { x: 508, y: 602, w: 3.6 },
          { x: 528, y: 595, w: 4.6 },
          { x: 554, y: 592, w: 3.2 },
          { x: 544, y: 608, w: 2.6 }
        ]
      },
      // 16. Gnarled ancient plum branch (古梅の枝) with organic calligraphy rhythm
      {
        tool: 'usuzumi',
        size: 26,
        points: [
          { x: 148, y: 696, w: 24 },
          { x: 316, y: 644, w: 19 },
          { x: 484, y: 614, w: 15 },
          { x: 646, y: 576, w: 11 },
          { x: 780, y: 540, w: 5 }
        ]
      },
      {
        tool: 'sumi',
        size: 13,
        points: [
          { x: 156, y: 692, w: 19 },
          { x: 268, y: 650, w: 15.5 },
          { x: 356, y: 626, w: 16.5 },
          { x: 482, y: 608, w: 12.5 },
          { x: 612, y: 582, w: 10 },
          { x: 724, y: 554, w: 6.5 },
          { x: 814, y: 522, w: 2.4 }
        ]
      },
      // 17. Expressive upward flowering plum twig 1
      {
        tool: 'sumi',
        size: 6,
        points: [
          { x: 606, y: 584, w: 6.8 },
          { x: 652, y: 534, w: 5.0 },
          { x: 694, y: 488, w: 3.6 },
          { x: 738, y: 438, w: 1.8 }
        ]
      },
      // 18. Secondary delicate plum twig 2 arching outward
      {
        tool: 'sumi',
        size: 6,
        points: [
          { x: 678, y: 564, w: 5.2 },
          { x: 732, y: 526, w: 3.6 },
          { x: 786, y: 486, w: 1.8 }
        ]
      },
      // 19. Lower-left small branch spur balancing composition
      {
        tool: 'sumi',
        size: 6,
        points: [
          { x: 306, y: 642, w: 7.2 },
          { x: 274, y: 682, w: 4.5 },
          { x: 244, y: 714, w: 2.0 }
        ]
      },
      // 20. Blooming multi-petal vermilion plum blossom cluster A (upper twig)
      {
        tool: 'shu',
        size: 13,
        points: [
          { x: 688, y: 478, w: 14 },
          { x: 702, y: 472, w: 14 },
          { x: 706, y: 486, w: 13 },
          { x: 692, y: 492, w: 13 },
          { x: 684, y: 484, w: 12 }
        ]
      },
      // 21. Blooming vermilion plum blossom cluster B (twig tip)
      {
        tool: 'shu',
        size: 13,
        points: [
          { x: 734, y: 432, w: 11.5 },
          { x: 746, y: 428, w: 11 },
          { x: 744, y: 440, w: 10.5 },
          { x: 732, y: 440, w: 10 }
        ]
      },
      // 22. Blooming vermilion plum blossom cluster C (outer right twig)
      {
        tool: 'shu',
        size: 13,
        points: [
          { x: 762, y: 492, w: 13 },
          { x: 776, y: 486, w: 12.5 },
          { x: 778, y: 500, w: 12 },
          { x: 764, y: 504, w: 12 }
        ]
      },
      // 23. Small vermilion plum buds along the branches
      {
        tool: 'shu',
        size: 6,
        points: [
          { x: 644, y: 540, w: 9.5 },
          { x: 650, y: 536, w: 8.5 }
        ]
      },
      {
        tool: 'shu',
        size: 6,
        points: [
          { x: 794, y: 526, w: 8.5 },
          { x: 800, y: 523, w: 7.5 }
        ]
      },
      {
        tool: 'shu',
        size: 6,
        points: [
          { x: 266, y: 694, w: 9.5 },
          { x: 272, y: 690, w: 8.5 }
        ]
      },
      // 24. Luminous gold (金泥) accent glint along beak ridge & primary tail plume
      {
        tool: 'gold',
        size: 3,
        points: [
          { x: 702, y: 254, w: 3.4 },
          { x: 752, y: 263, w: 2.6 },
          { x: 786, y: 270, w: 1.6 }
        ]
      },
      {
        tool: 'gold',
        size: 3,
        points: [
          { x: 356, y: 546, w: 3.8 },
          { x: 266, y: 620, w: 2.8 },
          { x: 186, y: 676, w: 1.6 }
        ]
      },
      // 25. Gold stamens (金泥の蕊) sparkling in the center of the plum blossoms
      {
        tool: 'gold',
        size: 6,
        points: [
          { x: 695, y: 482, w: 5.5 },
          { x: 697, y: 483, w: 5.0 }
        ]
      },
      {
        tool: 'gold',
        size: 6,
        points: [
          { x: 739, y: 435, w: 4.5 },
          { x: 741, y: 436, w: 4.2 }
        ]
      },
      {
        tool: 'gold',
        size: 6,
        points: [
          { x: 770, y: 495, w: 5.2 },
          { x: 772, y: 496, w: 4.8 }
        ]
      }
    ]
  };

  const SAMPLE_ARTWORKS = [
    TITLE_DEMO_ARTWORK,
    {
      id: 'sample_cat_minimal',
      title: '空を見上げる黒猫',
      subtitle: '墨の塊を毛並みに見立て、耳と金の瞳を宿す',
      seed: 314159,
      rotation: 0,
      pinkSplashed: false,
      splatOpts: { power: 1, dir: 0 },
      stampText: '見立',
      stampStyle: 'shubun',
      signaturePos: 'right',
      quizAuthorHint: '身近な動物',
      strokes: [
        // Left pointed ear
        {
          tool: 'sumi',
          size: 13,
          points: [
            { x: 368, y: 424, w: 13 },
            { x: 354, y: 318, w: 11 },
            { x: 422, y: 386, w: 12 }
          ]
        },
        // Right pointed ear
        {
          tool: 'sumi',
          size: 13,
          points: [
            { x: 480, y: 386, w: 12 },
            { x: 540, y: 316, w: 11 },
            { x: 534, y: 426, w: 13 }
          ]
        },
        // Seated cat torso + front paws
        {
          tool: 'sumi',
          size: 13,
          points: [
            { x: 384, y: 472, w: 14 },
            { x: 344, y: 586, w: 15 },
            { x: 360, y: 724, w: 14 },
            { x: 448, y: 736, w: 13 },
            { x: 526, y: 726, w: 14 },
            { x: 536, y: 590, w: 13 },
            { x: 512, y: 476, w: 12 }
          ]
        },
        // Graceful S-curved tail sweeping right
        {
          tool: 'sumi',
          size: 13,
          points: [
            { x: 522, y: 716, w: 12 },
            { x: 618, y: 718, w: 11 },
            { x: 678, y: 656, w: 9 },
            { x: 654, y: 580, w: 6 }
          ]
        },
        // Glowing golden eye glints
        {
          tool: 'gold',
          size: 13,
          points: [
            { x: 424, y: 446, w: 11 },
            { x: 432, y: 444, w: 10 }
          ]
        },
        {
          tool: 'gold',
          size: 13,
          points: [
            { x: 482, y: 444, w: 11 },
            { x: 490, y: 442, w: 10 }
          ]
        }
      ]
    },
    {
      id: 'sample_ramen_minimal',
      title: '湯気立つラーメン',
      subtitle: '飛び散る墨を湯気と具材に見立て、丼と箸を添える',
      seed: 271828,
      rotation: 0,
      pinkSplashed: false,
      splatOpts: { power: 1, dir: 0 },
      stampText: '極',
      stampStyle: 'hakubun',
      signaturePos: 'right',
      quizAuthorHint: 'アツアツの食べ物',
      strokes: [
        // Bowl rim ellipse
        {
          tool: 'sumi',
          size: 13,
          points: [
            { x: 225, y: 585, w: 13 },
            { x: 355, y: 612, w: 12 },
            { x: 545, y: 612, w: 12 },
            { x: 675, y: 585, w: 13 }
          ]
        },
        // Bowl body & base foot
        {
          tool: 'sumi',
          size: 13,
          points: [
            { x: 238, y: 594, w: 13 },
            { x: 286, y: 724, w: 14 },
            { x: 378, y: 774, w: 13 },
            { x: 522, y: 774, w: 13 },
            { x: 614, y: 724, w: 14 },
            { x: 662, y: 594, w: 13 }
          ]
        },
        // Gold decorative thunder motif accent on the bowl
        {
          tool: 'gold',
          size: 6,
          points: [
            { x: 315, y: 654, w: 6 },
            { x: 450, y: 666, w: 6 },
            { x: 585, y: 654, w: 6 }
          ]
        },
        // Chopsticks lifting noodles into the splatter
        {
          tool: 'sumi',
          size: 6,
          points: [
            { x: 465, y: 562, w: 6 },
            { x: 615, y: 440, w: 7 },
            { x: 742, y: 348, w: 8 }
          ]
        }
      ]
    },
    {
      id: 'sample_phoenix_gold',
      title: '羽ばたく鳳凰',
      subtitle: '紅しぶきを翼に見立て、首筋と金泥の尾羽を流す',
      seed: 888421,
      rotation: 0,
      pinkSplashed: true,
      splatOpts: { power: 2, dir: 3 },
      stampText: '雅',
      stampStyle: 'shubun',
      signaturePos: 'left',
      quizAuthorHint: '伝説の鳥',
      strokes: [
        // Graceful neck & crest curve
        {
          tool: 'sumi',
          size: 13,
          points: [
            { x: 446, y: 428, w: 15 },
            { x: 412, y: 316, w: 12 },
            { x: 444, y: 236, w: 10 },
            { x: 492, y: 222, w: 6 }
          ]
        },
        // Sharp beak
        {
          tool: 'gold',
          size: 6,
          points: [
            { x: 486, y: 224, w: 7 },
            { x: 540, y: 238, w: 3 }
          ]
        },
        // Flowing lower body into bottom negative space
        {
          tool: 'sumi',
          size: 13,
          points: [
            { x: 454, y: 444, w: 14 },
            { x: 468, y: 572, w: 12 },
            { x: 422, y: 716, w: 8 },
            { x: 356, y: 814, w: 3 }
          ]
        },
        // Sweeping golden tail plume 1
        {
          tool: 'gold',
          size: 6,
          points: [
            { x: 472, y: 548, w: 7 },
            { x: 526, y: 676, w: 6 },
            { x: 618, y: 792, w: 3 }
          ]
        },
        // Sweeping golden tail plume 2
        {
          tool: 'gold',
          size: 6,
          points: [
            { x: 460, y: 562, w: 6 },
            { x: 472, y: 706, w: 5 },
            { x: 512, y: 822, w: 2.5 }
          ]
        }
      ]
    }
  ];

  const MITATE_INSPIRATION_TIPS = [
    'まずは「白修正」で黒い塊に小さな目玉を入れてみると、一気に生き物の表情が浮かび上がります。',
    '「回転」で和紙を90°ずつ回すと、さっきまで見えなかった横顔や鳥の翼がふいに現れます。',
    '下の白い余白に器・胴体・地面・足などを描き足すと、上の墨が自然と風景やキャラクターに変わります。',
    '飛び散った細かい点々を「湯気・花火・毛並み・羽ばたき・星空」に見立てると世界が一気に広がります。',
    'さらっと勢いで仕上げても、細部までじっくり描き込んでも自由。最後は「題名の言い切り」が決め手です。',
    '「淡墨」でうっすら影や奥行きを重ね、「金泥」で光を一差し入れると一気に美術作品らしい佇まいになります。'
  ];

  exports.TITLE_DEMO_ARTWORK = TITLE_DEMO_ARTWORK;
  exports.SAMPLE_ARTWORKS = SAMPLE_ARTWORKS;
  exports.MITATE_INSPIRATION_TIPS = MITATE_INSPIRATION_TIPS;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.SumiMitate = window.SumiMitate || {}));
