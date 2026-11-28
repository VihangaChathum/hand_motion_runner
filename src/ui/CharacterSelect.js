/**
 * CharacterSelect.js
 * Interactive Character Selection Modal.
 * Allows the player to switch between:
 * - 🏃 HUMAN RUNNER (Alex - Sprint Champion)
 * - 🐕 DOG RUNNER (Buddy - Golden Hound)
 * - 🐈 CAT RUNNER (Luna - Shadow Feline)
 */

export class CharacterSelect {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks; // onSelect(characterType), onClose()
    this.selectedType = 'human';

    // Load saved character preference if available
    try {
      const saved = localStorage.getItem('motion_runner_character');
      if (saved && ['human', 'dog', 'cat'].includes(saved)) {
        this.selectedType = saved;
      }
    } catch (e) {}

    this.element = null;
    this.createElements();
  }

  createElements() {
    this.element = document.createElement('div');
    this.element.className = 'modal-overlay hidden';
    this.element.id = 'character-select-modal';

    this.element.innerHTML = `
      <div class="modal-box glass-panel char-select-panel">
        <div class="modal-header">
          <div class="modal-title-group">
            <span class="cyber-badge">ROSTER</span>
            <h2 class="modal-title">CHOOSE YOUR RUNNER</h2>
          </div>
          <button id="btn-close-char-select" class="btn-close-icon" title="Close">✕</button>
        </div>

        <p class="char-select-subtitle">Select your character for the 3D hand-motion subway run:</p>

        <!-- 3 Character Cards Grid -->
        <div class="char-cards-grid">
          <!-- 1. Human Runner -->
          <div class="char-card ${this.selectedType === 'human' ? 'active' : ''}" data-type="human" id="card-char-human">
            <div class="char-card-glow"></div>
            <div class="char-card-badge">ATHLETE</div>
            <div class="char-icon">🏃</div>
            <h3 class="char-name">HUMAN RUNNER</h3>
            <span class="char-alias">Alex &bull; Sprint Champion</span>
            <p class="char-desc">Realistic athletic sprinter with natural human anatomy, biomechanical gait, and sports gear.</p>
            <div class="char-stats">
              <div class="stat-pill">SPEED: <span>★★★★★</span></div>
              <div class="stat-pill">AGILITY: <span>★★★★☆</span></div>
              <div class="stat-pill">JUMP: <span>★★★★★</span></div>
            </div>
            <button class="btn btn-select-char">${this.selectedType === 'human' ? '✓ SELECTED' : 'SELECT'}</button>
          </div>

          <!-- 2. Dog Runner -->
          <div class="char-card ${this.selectedType === 'dog' ? 'active' : ''}" data-type="dog" id="card-char-dog">
            <div class="char-card-glow"></div>
            <div class="char-card-badge badge-dog">CANINE</div>
            <div class="char-icon">🐕</div>
            <h3 class="char-name">DOG RUNNER</h3>
            <span class="char-alias">Buddy &bull; Golden Hound</span>
            <p class="char-desc">Energetic 4-legged golden canine with athletic gallop stride, floppy ears, and joyful wagging tail.</p>
            <div class="char-stats">
              <div class="stat-pill">SPEED: <span>★★★★★</span></div>
              <div class="stat-pill">AGILITY: <span>★★★★★</span></div>
              <div class="stat-pill">JUMP: <span>★★★★☆</span></div>
            </div>
            <button class="btn btn-select-char">${this.selectedType === 'dog' ? '✓ SELECTED' : 'SELECT'}</button>
          </div>

          <!-- 3. Cat Runner -->
          <div class="char-card ${this.selectedType === 'cat' ? 'active' : ''}" data-type="cat" id="card-char-cat">
            <div class="char-card-glow"></div>
            <div class="char-card-badge badge-cat">FELINE</div>
            <div class="char-icon">🐈</div>
            <h3 class="char-name">CAT RUNNER</h3>
            <span class="char-alias">Luna &bull; Shadow Feline</span>
            <p class="char-desc">Sleek agile cat with fluid cheetah sprint gait, pointed ears, arched leaps, and streamlined slides.</p>
            <div class="char-stats">
              <div class="stat-pill">SPEED: <span>★★★★☆</span></div>
              <div class="stat-pill">AGILITY: <span>★★★★★</span></div>
              <div class="stat-pill">JUMP: <span>★★★★★</span></div>
            </div>
            <button class="btn btn-select-char">${this.selectedType === 'cat' ? '✓ SELECTED' : 'SELECT'}</button>
          </div>
        </div>

        <!-- Footer Actions -->
        <div class="char-select-footer">
          <button id="btn-confirm-char" class="btn btn-primary btn-glow">
            <span>READY &bull; PLAY GAME</span>
          </button>
        </div>
      </div>
    `;

    this.container.appendChild(this.element);
    this.bindEvents();
  }

  bindEvents() {
    // Close button
    const btnClose = this.element.querySelector('#btn-close-char-select');
    if (btnClose) {
      btnClose.addEventListener('click', () => this.hide());
    }

    // Confirm button
    const btnConfirm = this.element.querySelector('#btn-confirm-char');
    if (btnConfirm) {
      btnConfirm.addEventListener('click', () => {
        this.selectCharacter(this.selectedType);
        this.hide();
      });
    }

    // Card click events
    const cards = this.element.querySelectorAll('.char-card');
    cards.forEach(card => {
      card.addEventListener('click', () => {
        const type = card.dataset.type;
        this.selectCharacter(type);
      });
    });
  }

  selectCharacter(type) {
    if (!['human', 'dog', 'cat'].includes(type)) return;
    this.selectedType = type;

    try {
      localStorage.setItem('motion_runner_character', type);
    } catch (e) {}

    // Update UI card classes & buttons
    const cards = this.element.querySelectorAll('.char-card');
    cards.forEach(card => {
      const isSelected = card.dataset.type === type;
      card.classList.toggle('active', isSelected);
      const btn = card.querySelector('.btn-select-char');
      if (btn) {
        btn.textContent = isSelected ? '✓ SELECTED' : 'SELECT';
      }
    });

    if (this.callbacks.onSelect) {
      this.callbacks.onSelect(type);
    }
  }

  show() {
    this.element.classList.remove('hidden');
  }

  hide() {
    this.element.classList.add('hidden');
    if (this.callbacks.onClose) {
      this.callbacks.onClose();
    }
  }

  getSelectedType() {
    return this.selectedType;
  }
}
