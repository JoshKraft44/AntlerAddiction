(() => {
  if (!window.HTMLDialogElement?.prototype.showModal) return;

  // Only enhance the known OptiMonk creative. A replacement campaign should render as supplied.
  const campaign = '.om-creative-672aa93989b3a3002316d76f .om-fullscreen';
  const dialog = document.getElementById('WelcomeOffer').content.querySelector('dialog').cloneNode(true);
  const closeButton = dialog.querySelector('.welcome-offer__close');
  const error = dialog.querySelector('#WelcomeOfferError');
  const viewport = window.visualViewport;
  let current;

  function fit() {
    // iOS can pan the visual viewport as well as shrink it when the keyboard opens.
    const height = viewport?.height ?? window.innerHeight;
    dialog.style.setProperty('--offer-height', height + 'px');
    dialog.style.setProperty('--offer-top', (viewport?.offsetTop ?? 0) + 'px');
    dialog.classList.toggle('is-short', height < 510);
    dialog.classList.toggle('is-compact', height < 410);
    dialog.classList.toggle('is-editing', height < 320 && dialog.classList.contains('is-email'));
  }

  function dismiss() {
    current?.querySelector('.om-popup-close')?.click();
  }

  closeButton.addEventListener('click', dismiss);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss();
  });

  if (!('closedBy' in dialog)) {
    const outside = (event) => {
      const rect = dialog.getBoundingClientRect();
      return event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom);
    };
    let startedOutside;
    dialog.addEventListener('pointerdown', (event) => { startedOutside = outside(event); });
    dialog.addEventListener('click', (event) => {
      if (startedOutside && outside(event)) dismiss();
    });
  }

  // OptiMonk renders its buttons as divs. Keep the original click handlers and validation.
  dialog.addEventListener('keydown', (event) => {
    if (event.target.matches('.om-button') && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      if (!event.repeat) event.target.click();
    }
  });

  function restore() {
    if (!current) return;
    // Return the original canvas for the coupon and product recommendations.
    viewport?.removeEventListener('resize', fit);
    viewport?.removeEventListener('scroll', fit);
    dialog.close();
    dialog.closest('.om-overlay')?.classList.remove('has-welcome-offer');
    dialog.replaceWith(dialog.querySelector('.om-outer-canvas'));
    current = null;
  }

  function sync() {
    const overlay = document.querySelector(campaign);
    const step = overlay?.querySelector('.om-canvas.actual');
    const canvas = step?.closest('.om-outer-canvas');
    if (!canvas || !overlay.getClientRects().length || !step.querySelector('.om-popup-close')) return restore();

    // Fall back to OptiMonk if the offer or the action order changes in the editor.
    const email = step.id === 'pge_OSXeJ9HQEwI';
    const buttons = step.querySelectorAll('.om-button');
    const input = step.querySelector('input[type="email"]');
    const valid = email
      ? input && buttons.length === 1 && buttons[0].id === 'ele_9-7la0FPLhL'
      : step.id === 'pge_2itrNwoXiJD' && buttons.length === 2 && buttons[1].id === 'ele_4PeYdJqGkKJ';
    if (!valid || !/(^|\D)10\s*%/.test(step.querySelector('.om-text')?.textContent)) return restore();

    // Surface the provider's tooltip in the dialog flow, including for screen readers.
    const feedback = step.querySelector('[data-balloon-visible="1"]')?.dataset.balloon || '';
    if (error.textContent !== feedback) error.textContent = feedback;
    input?.setAttribute('aria-invalid', String(Boolean(feedback)));
    if (step === current) return;

    current = step;
    dialog.classList.toggle('is-email', email);
    fit();
    const labels = email ? ['Get my code'] : ['Get 10% off', "I'll pay more"];
    buttons.forEach((button, index) => {
      button.tabIndex = 0;
      button.setAttribute('role', 'button');
      const label = button.querySelector('span');
      if (label) label.textContent = labels[index];
    });
    input?.setAttribute('aria-label', 'Email address');
    input?.setAttribute('aria-describedby', 'WelcomeOfferError');

    if (!dialog.open) {
      overlay.classList.add('has-welcome-offer');
      canvas.before(dialog);
      dialog.querySelector('.welcome-offer__content').append(canvas);
      viewport?.addEventListener('resize', fit);
      viewport?.addEventListener('scroll', fit);
      dialog.showModal();
    } else {
      (input || closeButton).focus({ preventScroll: true });
    }
  }

  // Watch only direct body additions until the asynchronous embed mounts.
  function connect() {
    const holder = document.getElementById('om-holder-campaign-1');
    if (!holder) return;
    mount.disconnect();
    new MutationObserver(sync).observe(holder, {
      childList: true, subtree: true, attributeFilter: ['class', 'style', 'data-balloon', 'data-balloon-visible']
    });
    sync();
  }
  const mount = new MutationObserver(connect);
  mount.observe(document.body, { childList: true });
  connect();
})();
