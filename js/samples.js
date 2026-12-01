/**
 * 墨見立 SUMI-MITATE — Curated Minimal-Stroke Sample Artworks ("見立てお手本")
 * & Creative Inspiration Nudges for Casual / Non-Artist Players.
 */
(function (exports) {
  'use strict';

  const SAMPLE_ARTWORKS = [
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

  exports.SAMPLE_ARTWORKS = SAMPLE_ARTWORKS;
  exports.MITATE_INSPIRATION_TIPS = MITATE_INSPIRATION_TIPS;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.SumiMitate = window.SumiMitate || {}));
