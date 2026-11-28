/**
 * Player.js
 * Multi-Character 3D Runner supporting:
 * 1. 🏃 HUMAN RUNNER: Realistic athletic human sprinter with biomechanical gait
 * 2. 🐕 DOG RUNNER: Playful golden retriever with fast 4-legged gallop, floppy ears & wagging tail
 * 3. 🐈 CAT RUNNER: Sleek agile feline with supple bounding strides, pointed ears & swishing tail
 *
 * Full lane interpolation, realistic parabolic jump arcs, low aerodynamic slides,
 * dynamic soft ground shadows, and precise collision bounding boxes.
 */

import * as THREE from 'three';

export const CharacterTypes = Object.freeze({
  HUMAN: 'human',
  DOG: 'dog',
  CAT: 'cat'
});

export class Player {
  constructor(scene) {
    this.scene = scene;

    // Lane configuration
    this.LANE_WIDTH = 3.2;
    this.currentLane = 0; // -1: Left, 0: Center, 1: Right
    this.targetLane = 0;
    this.laneTransitionSpeed = 14.0; // Interpolation speed

    // Vertical state (Jump)
    this.isJumping = false;
    this.jumpHeight = 3.3;
    this.jumpDuration = 0.72; // seconds
    this.jumpTimer = 0;
    this.baseY = 0;

    // Slide state
    this.isSliding = false;
    this.slideDuration = 0.70; // seconds
    this.slideTimer = 0;

    // Movement & animation state
    this.runAnimTime = 0;
    this.isDead = false;

    // Active character type (default loaded from storage if available)
    let savedChar = 'human';
    try {
      const stored = localStorage.getItem('motion_runner_character');
      if (stored && ['human', 'dog', 'cat'].includes(stored)) {
        savedChar = stored;
      }
    } catch (e) {}
    this.characterType = savedChar;

    // Bounding Box for collisions
    this.box = new THREE.Box3();
    this.normalBoxSize = new THREE.Vector3(1.1, 2.1, 1.0);
    this.slideBoxSize = new THREE.Vector3(1.1, 0.8, 1.5);
    this.currentBoxSize = this.normalBoxSize.clone();

    // 3D Model root group
    this.mesh = new THREE.Group();
    this.mesh.position.set(0, 0, 0);

    // Build selected character
    this.setCharacter(this.characterType);

    this.scene.add(this.mesh);
  }

  setCharacter(type) {
    if (!['human', 'dog', 'cat'].includes(type)) type = 'human';
    this.characterType = type;

    // Remove old children
    while (this.mesh.children.length > 0) {
      this.mesh.remove(this.mesh.children[0]);
    }

    if (this.characterType === 'dog') {
      this.buildDogCharacter();
      this.normalBoxSize.set(1.1, 1.4, 1.4);
      this.slideBoxSize.set(1.1, 0.65, 1.6);
    } else if (this.characterType === 'cat') {
      this.buildCatCharacter();
      this.normalBoxSize.set(1.0, 1.3, 1.3);
      this.slideBoxSize.set(1.0, 0.55, 1.5);
    } else {
      this.buildHumanCharacter();
      this.normalBoxSize.set(1.1, 2.1, 1.0);
      this.slideBoxSize.set(1.1, 0.8, 1.5);
    }

    // Build Ground Shadow
    this.buildGroundShadow();
    this.updateBoundingBox();
  }

  buildGroundShadow() {
    const shadowGeo = new THREE.PlaneGeometry(1.2, 1.6);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.38,
      depthWrite: false
    });
    this.shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.y = 0.02;
    this.mesh.add(this.shadowMesh);
  }

  // =========================================================================
  // 1. HUMAN CHARACTER BUILDER
  // =========================================================================
  buildHumanCharacter() {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xebaf88, roughness: 0.65, metalness: 0.05 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x241812, roughness: 0.85, metalness: 0.05 });
    const jerseyMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45, metalness: 0.1 });
    const jerseyTrimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.3 });
    const shortsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.05 });
    const shoeUpperMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.4 });
    const shoeSoleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.05 });
    const sunglassLensMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.05, metalness: 0.95 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });

    // Pelvis
    this.pelvisGroup = new THREE.Group();
    this.pelvisGroup.position.y = 1.02;
    this.mesh.add(this.pelvisGroup);

    const pelvisGeo = new THREE.CylinderGeometry(0.24, 0.21, 0.22, 16);
    const pelvisMesh = new THREE.Mesh(pelvisGeo, shortsMat);
    pelvisMesh.castShadow = true;
    this.pelvisGroup.add(pelvisMesh);

    // Torso
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.set(0, 0.10, 0);
    this.pelvisGroup.add(this.torsoGroup);

    const chestGeo = new THREE.CylinderGeometry(0.27, 0.22, 0.52, 16);
    const chestMesh = new THREE.Mesh(chestGeo, jerseyMat);
    chestMesh.position.y = 0.28;
    chestMesh.scale.set(1.15, 1.0, 0.85);
    chestMesh.castShadow = true;
    this.torsoGroup.add(chestMesh);

    const stripeGeo = new THREE.BoxGeometry(0.50, 0.04, 0.38);
    const stripeMesh = new THREE.Mesh(stripeGeo, jerseyTrimMat);
    stripeMesh.position.set(0, 0.38, 0);
    this.torsoGroup.add(stripeMesh);

    // Neck & Head
    const neckGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.12, 12);
    const neckMesh = new THREE.Mesh(neckGeo, skinMat);
    neckMesh.position.set(0, 0.58, 0);
    this.torsoGroup.add(neckMesh);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.70, 0);
    this.torsoGroup.add(this.headGroup);

    const headGeo = new THREE.SphereGeometry(0.14, 16, 14);
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);

    const hairGeo = new THREE.SphereGeometry(0.145, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const hairMesh = new THREE.Mesh(hairGeo, hairMat);
    hairMesh.position.set(0, 0.02, -0.01);
    this.headGroup.add(hairMesh);

    const glassesGeo = new THREE.BoxGeometry(0.22, 0.05, 0.12);
    const glassesMesh = new THREE.Mesh(glassesGeo, sunglassLensMat);
    glassesMesh.position.set(0, 0.02, 0.10);
    this.headGroup.add(glassesMesh);

    // Arms
    const createArm = (isLeft) => {
      const side = isLeft ? -1 : 1;
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.30, 0.46, 0);

      const upperArmGeo = new THREE.CylinderGeometry(0.06, 0.055, 0.28, 12);
      const upperArmMesh = new THREE.Mesh(upperArmGeo, skinMat);
      upperArmMesh.position.y = -0.14;
      shoulder.add(upperArmMesh);

      const elbow = new THREE.Group();
      elbow.position.y = -0.28;
      shoulder.add(elbow);

      const foreArmGeo = new THREE.CylinderGeometry(0.055, 0.048, 0.26, 12);
      const foreArmMesh = new THREE.Mesh(foreArmGeo, skinMat);
      foreArmMesh.position.y = -0.13;
      elbow.add(foreArmMesh);

      const handGeo = new THREE.SphereGeometry(0.05, 10, 8);
      const handMesh = new THREE.Mesh(handGeo, skinMat);
      handMesh.position.y = -0.27;
      elbow.add(handMesh);

      elbow.rotation.x = 1.45;
      elbow.rotation.z = side * 0.18;
      return { shoulder, elbow };
    };

    const leftArm = createArm(true);
    this.leftShoulder = leftArm.shoulder;
    this.leftElbow = leftArm.elbow;
    this.torsoGroup.add(this.leftShoulder);

    const rightArm = createArm(false);
    this.rightShoulder = rightArm.shoulder;
    this.rightElbow = rightArm.elbow;
    this.torsoGroup.add(this.rightShoulder);

    // Legs
    const createLeg = (isLeft) => {
      const side = isLeft ? -1 : 1;
      const hip = new THREE.Group();
      hip.position.set(side * 0.13, -0.10, 0);

      const thighGeo = new THREE.CylinderGeometry(0.095, 0.08, 0.44, 14);
      const thighMesh = new THREE.Mesh(thighGeo, skinMat);
      thighMesh.position.y = -0.22;
      hip.add(thighMesh);

      const knee = new THREE.Group();
      knee.position.y = -0.44;
      hip.add(knee);

      const shinGeo = new THREE.CylinderGeometry(0.075, 0.065, 0.42, 14);
      const shinMesh = new THREE.Mesh(shinGeo, skinMat);
      shinMesh.position.y = -0.21;
      knee.add(shinMesh);

      const foot = new THREE.Group();
      foot.position.set(0, -0.42, 0.04);
      knee.add(foot);

      const shoeGeo = new THREE.BoxGeometry(0.12, 0.08, 0.26);
      const shoeMesh = new THREE.Mesh(shoeGeo, shoeUpperMat);
      shoeMesh.position.set(0, 0.04, 0.04);
      foot.add(shoeMesh);

      const soleGeo = new THREE.BoxGeometry(0.13, 0.03, 0.28);
      const soleMesh = new THREE.Mesh(soleGeo, shoeSoleMat);
      soleMesh.position.set(0, 0.01, 0.04);
      foot.add(soleMesh);

      return { hip, knee, foot };
    };

    const leftLeg = createLeg(true);
    this.leftHip = leftLeg.hip;
    this.leftKnee = leftLeg.knee;
    this.leftFoot = leftLeg.foot;
    this.pelvisGroup.add(this.leftHip);

    const rightLeg = createLeg(false);
    this.rightHip = rightLeg.hip;
    this.rightKnee = rightLeg.knee;
    this.rightFoot = rightLeg.foot;
    this.pelvisGroup.add(this.rightHip);
  }

  // =========================================================================
  // 2. DOG RUNNER BUILDER (Buddy - Golden Hound)
  // =========================================================================
  buildDogCharacter() {
    const furMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.70, metalness: 0.05 }); // Warm golden coat
    const creamFurMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 }); // Cream chest/belly
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.4 }); // Dark nose & claws
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.5 }); // Dark glossy eyes
    const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const tongueMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.3 }); // Happy pink tongue
    const collarMat = new THREE.MeshStandardMaterial({ color: 0x00f0ff, roughness: 0.2, metalness: 0.8 }); // Cyan cyber collar
    const tagMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.1, metalness: 0.9 }); // Shiny gold tag

    this.dogRoot = new THREE.Group();
    this.dogRoot.position.set(0, 0.55, 0);
    this.dogRoot.rotation.y = Math.PI; // Rotate 180 degrees so dog faces forward down the tracks
    this.mesh.add(this.dogRoot);

    // Torso / Ribcage
    this.dogBody = new THREE.Group();
    this.dogRoot.add(this.dogBody);

    const ribGeo = new THREE.CylinderGeometry(0.24, 0.22, 0.72, 16);
    const ribMesh = new THREE.Mesh(ribGeo, furMat);
    ribMesh.rotation.x = Math.PI / 2;
    ribMesh.castShadow = true;
    this.dogBody.add(ribMesh);

    const chestAccentGeo = new THREE.CylinderGeometry(0.18, 0.16, 0.40, 16);
    const chestAccent = new THREE.Mesh(chestAccentGeo, creamFurMat);
    chestAccent.position.set(0, -0.06, 0.16);
    chestAccent.rotation.x = Math.PI / 2;
    this.dogBody.add(chestAccent);

    // Neck & Head
    this.dogNeck = new THREE.Group();
    this.dogNeck.position.set(0, 0.16, 0.36);
    this.dogBody.add(this.dogNeck);

    const neckGeo = new THREE.CylinderGeometry(0.16, 0.19, 0.28, 14);
    const neckMesh = new THREE.Mesh(neckGeo, furMat);
    neckMesh.rotation.x = 0.40;
    neckMesh.position.y = 0.10;
    this.dogNeck.add(neckMesh);

    // Collar & Gold Tag
    const collarGeo = new THREE.TorusGeometry(0.18, 0.035, 8, 20);
    const collarMesh = new THREE.Mesh(collarGeo, collarMat);
    collarMesh.position.set(0, 0.08, 0.05);
    collarMesh.rotation.x = Math.PI / 2 + 0.40;
    this.dogNeck.add(collarMesh);

    const tagGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.015, 12);
    const tagMesh = new THREE.Mesh(tagGeo, tagMat);
    tagMesh.position.set(0, 0.01, 0.22);
    tagMesh.rotation.x = Math.PI / 2;
    this.dogNeck.add(tagMesh);

    // Dog Head
    this.dogHead = new THREE.Group();
    this.dogHead.position.set(0, 0.24, 0.10);
    this.dogNeck.add(this.dogHead);

    const craniumGeo = new THREE.BoxGeometry(0.28, 0.26, 0.28);
    const craniumMesh = new THREE.Mesh(craniumGeo, furMat);
    craniumMesh.castShadow = true;
    this.dogHead.add(craniumMesh);

    // Muzzle / Snout
    const snoutGeo = new THREE.BoxGeometry(0.18, 0.14, 0.24);
    const snoutMesh = new THREE.Mesh(snoutGeo, creamFurMat);
    snoutMesh.position.set(0, -0.05, 0.22);
    this.dogHead.add(snoutMesh);

    // Nose Tip
    const noseGeo = new THREE.BoxGeometry(0.08, 0.06, 0.06);
    const noseMesh = new THREE.Mesh(noseGeo, darkMat);
    noseMesh.position.set(0, 0.01, 0.34);
    this.dogHead.add(noseMesh);

    // Tongue
    const tongueGeo = new THREE.BoxGeometry(0.08, 0.02, 0.10);
    const tongueMesh = new THREE.Mesh(tongueGeo, tongueMat);
    tongueMesh.position.set(0, -0.11, 0.26);
    tongueMesh.rotation.x = 0.25;
    this.dogHead.add(tongueMesh);

    // Eyes
    [-0.09, 0.09].forEach(side => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), eyeMat);
      eye.position.set(side, 0.05, 0.14);
      this.dogHead.add(eye);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), eyeWhiteMat);
      glint.position.set(side + 0.01, 0.06, 0.165);
      this.dogHead.add(glint);
    });

    // Floppy Retriever Ears
    this.dogEarL = new THREE.Group();
    this.dogEarL.position.set(-0.16, 0.10, -0.02);
    this.dogHead.add(this.dogEarL);
    const earGeo = new THREE.BoxGeometry(0.06, 0.22, 0.12);
    const earMeshL = new THREE.Mesh(earGeo, furMat);
    earMeshL.position.set(0, -0.09, 0);
    earMeshL.rotation.z = -0.18;
    this.dogEarL.add(earMeshL);

    this.dogEarR = new THREE.Group();
    this.dogEarR.position.set(0.16, 0.10, -0.02);
    this.dogHead.add(this.dogEarR);
    const earMeshR = new THREE.Mesh(earGeo, furMat);
    earMeshR.position.set(0, -0.09, 0);
    earMeshR.rotation.z = 0.18;
    this.dogEarR.add(earMeshR);

    // 4 Articulated Legs
    const createDogLeg = (x, z, isFront) => {
      const legGroup = new THREE.Group();
      legGroup.position.set(x, -0.10, z);

      const upperGeo = new THREE.CylinderGeometry(0.08, 0.065, 0.26, 12);
      const upper = new THREE.Mesh(upperGeo, furMat);
      upper.position.y = -0.13;
      legGroup.add(upper);

      const lower = new THREE.Group();
      lower.position.y = -0.26;
      legGroup.add(lower);

      const lowerGeo = new THREE.CylinderGeometry(0.06, 0.05, 0.22, 12);
      const lowerMesh = new THREE.Mesh(lowerGeo, creamFurMat);
      lowerMesh.position.y = -0.11;
      lower.add(lowerMesh);

      const pawGeo = new THREE.BoxGeometry(0.10, 0.06, 0.14);
      const paw = new THREE.Mesh(pawGeo, creamFurMat);
      paw.position.set(0, -0.21, 0.03);
      lower.add(paw);

      return { legGroup, lower };
    };

    const fl = createDogLeg(-0.16, 0.24, true);
    this.dogFrontL = fl.legGroup;
    this.dogBody.add(this.dogFrontL);

    const fr = createDogLeg(0.16, 0.24, true);
    this.dogFrontR = fr.legGroup;
    this.dogBody.add(this.dogFrontR);

    const hl = createDogLeg(-0.15, -0.26, false);
    this.dogHindL = hl.legGroup;
    this.dogBody.add(this.dogHindL);

    const hr = createDogLeg(0.15, -0.26, false);
    this.dogHindR = hr.legGroup;
    this.dogBody.add(this.dogHindR);

    // Joyful Wagging Bushy Tail
    this.dogTail = new THREE.Group();
    this.dogTail.position.set(0, 0.14, -0.36);
    this.dogBody.add(this.dogTail);

    const tailGeo = new THREE.CylinderGeometry(0.05, 0.08, 0.40, 10);
    const tailMesh = new THREE.Mesh(tailGeo, furMat);
    tailMesh.position.set(0, 0.16, -0.14);
    tailMesh.rotation.x = -0.70;
    this.dogTail.add(tailMesh);
  }

  // =========================================================================
  // 3. CAT RUNNER BUILDER (Luna - Shadow Feline)
  // =========================================================================
  buildCatCharacter() {
    const catCoatMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55, metalness: 0.05 }); // Vibrant ginger coat
    const catWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.60 }); // White bib & socks
    const catEyeMat = new THREE.MeshBasicMaterial({ color: 0x10b981 }); // Radiant emerald green feline eyes
    const catPupilMat = new THREE.MeshBasicMaterial({ color: 0x050505 }); // Feline vertical slit
    const catNoseMat = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.2 }); // Soft pink nose
    const innerEarMat = new THREE.MeshStandardMaterial({ color: 0xfecdd3, roughness: 0.4 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.2, metalness: 0.8 }); // Neon purple collar
    const bellMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.1, metalness: 0.9 }); // Gold bell

    this.catRoot = new THREE.Group();
    this.catRoot.position.set(0, 0.45, 0);
    this.catRoot.rotation.y = Math.PI; // Rotate 180 degrees so cat faces forward down the tracks
    this.mesh.add(this.catRoot);

    // Torso / Spine
    this.catBody = new THREE.Group();
    this.catRoot.add(this.catBody);

    const bodyGeo = new THREE.CylinderGeometry(0.18, 0.16, 0.64, 16);
    const bodyMesh = new THREE.Mesh(bodyGeo, catCoatMat);
    bodyMesh.rotation.x = Math.PI / 2;
    bodyMesh.castShadow = true;
    this.catBody.add(bodyMesh);

    const bibGeo = new THREE.CylinderGeometry(0.12, 0.10, 0.32, 14);
    const bibMesh = new THREE.Mesh(bibGeo, catWhiteMat);
    bibMesh.position.set(0, -0.06, 0.15);
    bibMesh.rotation.x = Math.PI / 2;
    this.catBody.add(bibMesh);

    // Neck & Collar
    this.catNeck = new THREE.Group();
    this.catNeck.position.set(0, 0.12, 0.30);
    this.catBody.add(this.catNeck);

    const neckGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.20, 12);
    const neckMesh = new THREE.Mesh(neckGeo, catCoatMat);
    neckMesh.rotation.x = 0.45;
    neckMesh.position.y = 0.08;
    this.catNeck.add(neckMesh);

    const collarMesh = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 8, 16), collarMat);
    collarMesh.position.set(0, 0.05, 0.04);
    collarMesh.rotation.x = Math.PI / 2 + 0.45;
    this.catNeck.add(collarMesh);

    const bellMesh = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), bellMat);
    bellMesh.position.set(0, 0.00, 0.16);
    this.catNeck.add(bellMesh);

    // Cat Head
    this.catHead = new THREE.Group();
    this.catHead.position.set(0, 0.18, 0.08);
    this.catNeck.add(this.catHead);

    const skullGeo = new THREE.SphereGeometry(0.16, 16, 12);
    const skullMesh = new THREE.Mesh(skullGeo, catCoatMat);
    skullMesh.scale.set(1.0, 0.90, 0.95);
    skullMesh.castShadow = true;
    this.catHead.add(skullMesh);

    // Cute Cat Muzzle
    const muzzleGeo = new THREE.BoxGeometry(0.12, 0.08, 0.10);
    const muzzleMesh = new THREE.Mesh(muzzleGeo, catWhiteMat);
    muzzleMesh.position.set(0, -0.05, 0.14);
    this.catHead.add(muzzleMesh);

    const noseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.03), catNoseMat);
    noseMesh.position.set(0, -0.02, 0.19);
    this.catHead.add(noseMesh);

    // Radiant Emerald Feline Eyes
    [-0.07, 0.07].forEach(side => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), catEyeMat);
      eye.position.set(side, 0.03, 0.13);
      this.catHead.add(eye);

      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.05, 0.02), catPupilMat);
      pupil.position.set(side, 0.03, 0.16);
      this.catHead.add(pupil);
    });

    // Pointed Triangular Cat Ears
    const earGeo = new THREE.ConeGeometry(0.08, 0.14, 4);
    const earL = new THREE.Mesh(earGeo, catCoatMat);
    earL.position.set(-0.10, 0.17, -0.02);
    earL.rotation.set(-0.2, 0, 0.35);
    this.catHead.add(earL);

    const innerEarL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.10, 4), innerEarMat);
    innerEarL.position.set(-0.09, 0.16, 0.01);
    innerEarL.rotation.set(-0.2, 0, 0.35);
    this.catHead.add(innerEarL);

    const earR = new THREE.Mesh(earGeo, catCoatMat);
    earR.position.set(0.10, 0.17, -0.02);
    earR.rotation.set(-0.2, 0, -0.35);
    this.catHead.add(earR);

    const innerEarR = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.10, 4), innerEarMat);
    innerEarR.position.set(0.09, 0.16, 0.01);
    innerEarR.rotation.set(-0.2, 0, -0.35);
    this.catHead.add(innerEarR);

    // 4 Articulated Feline Legs with White Paw Socks
    const createCatLeg = (x, z) => {
      const legGroup = new THREE.Group();
      legGroup.position.set(x, -0.08, z);

      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.22, 10), catCoatMat);
      upper.position.y = -0.11;
      legGroup.add(upper);

      const lower = new THREE.Group();
      lower.position.y = -0.22;
      legGroup.add(lower);

      const lowerMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.18, 10), catWhiteMat);
      lowerMesh.position.y = -0.09;
      lower.add(lowerMesh);

      const paw = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.04, 0.11), catWhiteMat);
      paw.position.set(0, -0.17, 0.02);
      lower.add(paw);

      return { legGroup, lower };
    };

    const fl = createCatLeg(-0.13, 0.20);
    this.catFrontL = fl.legGroup;
    this.catBody.add(this.catFrontL);

    const fr = createCatLeg(0.13, 0.20);
    this.catFrontR = fr.legGroup;
    this.catBody.add(this.catFrontR);

    const hl = createCatLeg(-0.12, -0.22);
    this.catHindL = hl.legGroup;
    this.catBody.add(this.catHindL);

    const hr = createCatLeg(0.12, -0.22);
    this.catHindR = hr.legGroup;
    this.catBody.add(this.catHindR);

    // Long Graceful Feline Tail (3 linked joints for fluid curves)
    this.catTail = new THREE.Group();
    this.catTail.position.set(0, 0.10, -0.30);
    this.catBody.add(this.catTail);

    const tailPart1 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.26, 8), catCoatMat);
    tailPart1.position.set(0, 0.10, -0.08);
    tailPart1.rotation.x = -0.75;
    this.catTail.add(tailPart1);

    this.catTailMid = new THREE.Group();
    this.catTailMid.position.set(0, 0.20, -0.16);
    this.catTail.add(this.catTailMid);

    const tailPart2 = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.035, 0.24, 8), catCoatMat);
    tailPart2.position.set(0, 0.10, 0.05);
    tailPart2.rotation.x = 0.50;
    this.catTailMid.add(tailPart2);
  }

  // =========================================================================
  // ACTIONS & KINEMATICS
  // =========================================================================

  reset() {
    this.currentLane = 0;
    this.targetLane = 0;
    this.mesh.position.set(0, 0, 0);
    this.mesh.rotation.set(0, 0, 0);
    this.isJumping = false;
    this.jumpTimer = 0;
    this.isDead = false;
    this.runAnimTime = 0;
    this.endSlide();
    if (this.characterType === 'dog' && this.dogRoot) {
      this.dogRoot.rotation.set(0, Math.PI, 0);
      this.dogRoot.position.set(0, 0.55, 0);
    } else if (this.characterType === 'cat' && this.catRoot) {
      this.catRoot.rotation.set(0, Math.PI, 0);
      this.catRoot.position.set(0, 0.45, 0);
    }
    this.updateBoundingBox();
  }

  setLane(lane) {
    if (this.isDead) return false;
    const clamped = Math.max(-1, Math.min(1, Math.round(lane)));
    if (this.targetLane !== clamped) {
      this.targetLane = clamped;
      return true;
    }
    return false;
  }

  moveLeft() {
    if (this.isDead) return false;
    if (this.targetLane > -1) {
      this.targetLane -= 1;
      return true;
    }
    return false;
  }

  moveRight() {
    if (this.isDead) return false;
    if (this.targetLane < 1) {
      this.targetLane += 1;
      return true;
    }
    return false;
  }

  jump() {
    if (this.isDead || this.isJumping) return false;
    if (this.isSliding) {
      this.endSlide();
    }
    this.isJumping = true;
    this.jumpTimer = 0;
    return true;
  }

  slide() {
    if (this.isDead) return false;
    if (this.isJumping) {
      this.isJumping = false;
      this.mesh.position.y = 0;
    }
    this.isSliding = true;
    this.slideTimer = 0;
    return true;
  }

  endSlide() {
    this.isSliding = false;
    this.slideTimer = 0;

    if (this.characterType === 'dog') {
      if (this.dogRoot) this.dogRoot.position.set(0, 0.55, 0);
      if (this.dogBody) this.dogBody.rotation.set(0, 0, 0);
      if (this.dogFrontL) this.dogFrontL.rotation.set(0, 0, 0);
      if (this.dogFrontR) this.dogFrontR.rotation.set(0, 0, 0);
      if (this.dogHindL) this.dogHindL.rotation.set(0, 0, 0);
      if (this.dogHindR) this.dogHindR.rotation.set(0, 0, 0);
    } else if (this.characterType === 'cat') {
      if (this.catRoot) this.catRoot.position.set(0, 0.45, 0);
      if (this.catBody) this.catBody.rotation.set(0, 0, 0);
      if (this.catFrontL) this.catFrontL.rotation.set(0, 0, 0);
      if (this.catFrontR) this.catFrontR.rotation.set(0, 0, 0);
      if (this.catHindL) this.catHindL.rotation.set(0, 0, 0);
      if (this.catHindR) this.catHindR.rotation.set(0, 0, 0);
    } else {
      if (this.pelvisGroup) {
        this.pelvisGroup.position.set(0, 1.02, 0);
        this.pelvisGroup.rotation.set(0, 0, 0);
      }
      if (this.torsoGroup) {
        this.torsoGroup.position.set(0, 0.10, 0);
        this.torsoGroup.rotation.set(0, 0, 0);
      }
      if (this.leftHip) this.leftHip.rotation.set(0, 0, 0);
      if (this.rightHip) this.rightHip.rotation.set(0, 0, 0);
      if (this.leftKnee) this.leftKnee.rotation.set(0, 0, 0);
      if (this.rightKnee) this.rightKnee.rotation.set(0, 0, 0);
      if (this.leftShoulder) this.leftShoulder.rotation.set(0, 0, 0);
      if (this.rightShoulder) this.rightShoulder.rotation.set(0, 0, 0);
      if (this.leftElbow) this.leftElbow.rotation.set(1.45, 0, -0.18);
      if (this.rightElbow) this.rightElbow.rotation.set(1.45, 0, 0.18);
    }
  }

  update(delta, currentSpeed) {
    if (this.isDead) return;

    // 1. Smooth Lane Interpolation & Athletic Banking
    const targetX = this.targetLane * this.LANE_WIDTH;
    const diffX = targetX - this.mesh.position.x;
    this.mesh.position.x += diffX * Math.min(1.0, this.laneTransitionSpeed * delta);

    const bankAngle = -diffX * 0.14;
    this.mesh.rotation.z = bankAngle;
    this.mesh.rotation.y = -diffX * 0.08;

    // 2. Parabolic Jump Arc
    if (this.isJumping) {
      this.jumpTimer += delta;
      const progress = this.jumpTimer / this.jumpDuration;

      if (progress >= 1.0) {
        this.isJumping = false;
        this.jumpTimer = 0;
        this.mesh.position.y = 0;
      } else {
        this.mesh.position.y = this.jumpHeight * 4.0 * progress * (1.0 - progress);
      }
    } else {
      this.mesh.position.y = 0;
    }

    // 3. Handle Slide Duration
    if (this.isSliding) {
      this.slideTimer += delta;
      if (this.slideTimer >= this.slideDuration) {
        this.endSlide();
      }
    }

    // 4. Character-Specific Animation Dispatch
    if (this.characterType === 'dog') {
      this.animateDog(delta, currentSpeed);
    } else if (this.characterType === 'cat') {
      this.animateCat(delta, currentSpeed);
    } else {
      this.animateHuman(delta, currentSpeed);
    }

    // 5. Update Dynamic Soft Ground Shadow
    if (this.shadowMesh) {
      this.shadowMesh.position.x = this.mesh.position.x;
      this.shadowMesh.position.z = this.mesh.position.z;
      const altitude = this.mesh.position.y;
      const shadowScale = Math.max(0.35, 1.0 - altitude * 0.22);
      this.shadowMesh.scale.set(shadowScale, shadowScale, shadowScale);
      this.shadowMesh.material.opacity = Math.max(0.10, 0.38 - altitude * 0.12);
    }

    // 6. Update Bounding Box
    this.updateBoundingBox();
  }

  // --- Human Animation ---
  animateHuman(delta, currentSpeed) {
    if (!this.pelvisGroup || !this.torsoGroup) return;

    if (this.isSliding) {
      this.pelvisGroup.position.y = 0.40;
      this.pelvisGroup.rotation.x = -Math.PI / 4;
      this.rightHip.rotation.x = -Math.PI / 2.2;
      this.rightKnee.rotation.x = 0.05;
      this.leftHip.rotation.x = -0.4;
      this.leftKnee.rotation.x = 1.6;
      this.leftShoulder.rotation.x = 0.4;
      this.rightShoulder.rotation.x = 0.4;
      this.leftElbow.rotation.x = 0.8;
      this.rightElbow.rotation.x = 0.8;
    } else if (this.isJumping) {
      this.pelvisGroup.position.y = 1.02;
      this.torsoGroup.rotation.x = 0.20;
      this.leftHip.rotation.x = -0.55;
      this.rightHip.rotation.x = 0.35;
      this.leftKnee.rotation.x = 0.85;
      this.rightKnee.rotation.x = 1.10;
      this.leftShoulder.rotation.x = -0.95;
      this.rightShoulder.rotation.x = -0.80;
      this.leftElbow.rotation.x = 0.90;
      this.rightElbow.rotation.x = 0.90;
    } else {
      // Ground running kinematics
      this.runAnimTime += delta * (currentSpeed * 0.70);
      const phase = this.runAnimTime;

      const legAmp = 0.75;
      this.leftHip.rotation.x = Math.sin(phase) * legAmp;
      this.rightHip.rotation.x = Math.sin(phase + Math.PI) * legAmp;

      this.leftKnee.rotation.x = Math.max(0, -Math.sin(phase)) * 1.30 + 0.12;
      this.rightKnee.rotation.x = Math.max(0, -Math.sin(phase + Math.PI)) * 1.30 + 0.12;

      this.leftFoot.rotation.x = -Math.sin(phase) * 0.25;
      this.rightFoot.rotation.x = -Math.sin(phase + Math.PI) * 0.25;

      const armAmp = 0.70;
      this.leftShoulder.rotation.x = -Math.sin(phase) * armAmp;
      this.rightShoulder.rotation.x = -Math.sin(phase + Math.PI) * armAmp;

      this.leftElbow.rotation.x = 1.45 + Math.sin(phase) * 0.25;
      this.rightElbow.rotation.x = 1.45 + Math.sin(phase + Math.PI) * 0.25;

      this.pelvisGroup.rotation.y = Math.sin(phase) * 0.08;
      this.torsoGroup.rotation.y = -Math.sin(phase) * 0.06;
      this.torsoGroup.rotation.x = 0.15;

      const bobbing = Math.abs(Math.sin(phase)) * 0.09;
      this.pelvisGroup.position.y = 1.02 + bobbing;
      this.headGroup.rotation.x = -0.08 - bobbing * 0.5;
    }
  }

  // --- Dog Animation ---
  animateDog(delta, currentSpeed) {
    if (!this.dogRoot || !this.dogBody) return;

    if (this.isSliding) {
      // Canine Low Belly Slide (streamlined flat crawl under obstacles)
      this.dogRoot.position.y = 0.24;
      this.dogBody.rotation.x = 0.12;
      this.dogFrontL.rotation.x = -1.2;
      this.dogFrontR.rotation.x = -1.2;
      this.dogHindL.rotation.x = 1.1;
      this.dogHindR.rotation.x = 1.1;
      this.dogHead.rotation.x = -0.25;
      this.dogTail.rotation.x = 0.15;
    } else if (this.isJumping) {
      // Canine Soaring Leap
      this.dogRoot.position.y = 0.55;
      this.dogBody.rotation.x = -0.22; // Back arches into leap
      this.dogFrontL.rotation.x = -0.85; // Front paws forward
      this.dogFrontR.rotation.x = -0.75;
      this.dogHindL.rotation.x = 0.90; // Hind paws kicking back
      this.dogHindR.rotation.x = 0.95;
      this.dogTail.rotation.y = 0;
      this.dogTail.rotation.x = -0.30;
      this.dogHead.rotation.x = 0.20;
    } else {
      // 4-Legged Canine Gallop Running Gait
      this.runAnimTime += delta * (currentSpeed * 0.85);
      const phase = this.runAnimTime;

      // Front vs Hind leg stride oscillation
      const gallopAmp = 0.85;
      this.dogFrontL.rotation.x = Math.sin(phase) * gallopAmp;
      this.dogFrontR.rotation.x = Math.sin(phase + 0.5) * gallopAmp;
      this.dogHindL.rotation.x = Math.sin(phase + Math.PI) * gallopAmp;
      this.dogHindR.rotation.x = Math.sin(phase + Math.PI + 0.5) * gallopAmp;

      // Spine & Ribcage pitch flexion during gallop
      this.dogBody.rotation.x = Math.sin(phase) * 0.12;

      // Running vertical bounce
      const bounce = Math.abs(Math.sin(phase)) * 0.08;
      this.dogRoot.position.y = 0.55 + bounce;

      // Joyful Tail Wagging (fast side-to-side wag)
      this.dogTail.rotation.y = Math.sin(phase * 2.2) * 0.45;
      this.dogTail.rotation.z = Math.cos(phase * 1.5) * 0.15;

      // Floppy Ear bounce
      this.dogEarL.rotation.z = -0.18 + Math.sin(phase) * 0.15;
      this.dogEarR.rotation.z = 0.18 - Math.sin(phase) * 0.15;

      // Head bobbing eagerly forward
      this.dogHead.rotation.x = Math.sin(phase * 0.8) * 0.08;
    }
  }

  // --- Cat Animation ---
  animateCat(delta, currentSpeed) {
    if (!this.catRoot || !this.catBody) return;

    if (this.isSliding) {
      // Feline Prowl Slide (low sleek flat pounce under hazard beams)
      this.catRoot.position.y = 0.18;
      this.catBody.rotation.x = 0.08;
      this.catFrontL.rotation.x = -1.35;
      this.catFrontR.rotation.x = -1.35;
      this.catHindL.rotation.x = 1.15;
      this.catHindR.rotation.x = 1.15;
      this.catHead.rotation.x = -0.20;
      this.catTail.rotation.y = 0.10;
    } else if (this.isJumping) {
      // Feline Arched Leap
      this.catRoot.position.y = 0.45;
      this.catBody.rotation.x = -0.28;
      this.catFrontL.rotation.x = -0.95;
      this.catFrontR.rotation.x = -0.90;
      this.catHindL.rotation.x = 1.05;
      this.catHindR.rotation.x = 1.10;
      this.catTail.rotation.x = -0.40;
      this.catHead.rotation.x = 0.25;
    } else {
      // Supple Feline Cheetah Sprint
      this.runAnimTime += delta * (currentSpeed * 0.90);
      const phase = this.runAnimTime;

      const strideAmp = 0.80;
      this.catFrontL.rotation.x = Math.sin(phase) * strideAmp;
      this.catFrontR.rotation.x = Math.sin(phase + 0.4) * strideAmp;
      this.catHindL.rotation.x = Math.sin(phase + Math.PI) * strideAmp;
      this.catHindR.rotation.x = Math.sin(phase + Math.PI + 0.4) * strideAmp;

      // Fluid spinal wave
      this.catBody.rotation.x = Math.sin(phase) * 0.14;
      this.catBody.rotation.y = Math.cos(phase * 0.5) * 0.06;

      const catBounce = Math.abs(Math.sin(phase)) * 0.06;
      this.catRoot.position.y = 0.45 + catBounce;

      // Graceful sinusoidal tail swishing for balance
      this.catTail.rotation.y = Math.sin(phase * 1.4) * 0.40;
      this.catTailMid.rotation.y = Math.sin(phase * 1.4 + 0.8) * 0.35;
      this.catHead.rotation.x = Math.sin(phase * 0.5) * 0.05;
    }
  }

  updateBoundingBox() {
    const center = this.mesh.position.clone();

    if (this.characterType === 'dog') {
      if (this.isSliding) {
        center.y += 0.30;
        this.box.setFromCenterAndSize(center, this.slideBoxSize);
      } else {
        center.y += 0.65;
        this.box.setFromCenterAndSize(center, this.normalBoxSize);
      }
    } else if (this.characterType === 'cat') {
      if (this.isSliding) {
        center.y += 0.25;
        this.box.setFromCenterAndSize(center, this.slideBoxSize);
      } else {
        center.y += 0.60;
        this.box.setFromCenterAndSize(center, this.normalBoxSize);
      }
    } else {
      if (this.isSliding) {
        center.y += 0.45;
        this.box.setFromCenterAndSize(center, this.slideBoxSize);
      } else {
        center.y += 1.05;
        this.box.setFromCenterAndSize(center, this.normalBoxSize);
      }
    }
  }

  triggerCrash() {
    this.isDead = true;
    if (this.characterType === 'dog') {
      if (this.dogRoot) {
        this.dogRoot.rotation.z = 1.0;
        this.dogRoot.position.y = 0.15;
      }
    } else if (this.characterType === 'cat') {
      if (this.catRoot) {
        this.catRoot.rotation.z = 1.0;
        this.catRoot.position.y = 0.12;
      }
    } else {
      if (this.pelvisGroup) {
        this.pelvisGroup.rotation.x = 1.1;
        this.pelvisGroup.rotation.z = 0.7;
      }
      if (this.torsoGroup) {
        this.torsoGroup.rotation.y = 0.5;
      }
    }
    this.mesh.position.y = 0.15;
  }
}
