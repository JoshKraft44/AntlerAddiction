(() => {
  if (!window.HTMLDialogElement?.prototype.showModal) return;

  // Only enhance the known OptiMonk creative. A replacement campaign should render as supplied.
  const campaign = '.om-creative-672aa93989b3a3002316d76f .om-fullscreen';
  const dialog = document.getElementById('WelcomeOffer').content.querySelector('dialog').cloneNode(true);
  const closeButton = dialog.querySelector('.welcome-offer__close');
  const error = dialog.querySelector('#WelcomeOfferError');
  const content = dialog.querySelector('.welcome-offer__content');
  const receipt = dialog.querySelector('.welcome-receipt');
  const coupon = receipt.querySelector('#WelcomeCoupon');
  const copyButton = receipt.querySelector('.welcome-receipt__copy');
  const status = receipt.querySelector('[role="status"]');
  const picks = receipt.querySelector('.welcome-receipt__picks');
  const addButtons = new Map();
  const viewport = window.visualViewport;
  let copyTimer;
  let current;

  function fit() {
    // iOS can pan the visual viewport as well as shrink it when the keyboard opens.
    const height = viewport?.height ?? window.innerHeight;
    dialog.style.setProperty('--offer-height', height + 'px');
    dialog.style.setProperty('--offer-top', (viewport?.offsetTop ?? 0) + 'px');
    dialog.classList.toggle('is-short', height < (dialog.classList.contains('is-confirmed') ? 560 : 510));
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

  async function copyCode() {
    clearTimeout(copyTimer);
    const code = coupon.textContent;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      status.textContent = 'Code copied';
    } catch {
      // Leave the actual code selectable on browsers that block the clipboard.
      window.getSelection()?.selectAllChildren(coupon);
      status.textContent = 'Copy the selected code manually.';
    }
    copyTimer = setTimeout(() => { status.textContent = ''; }, 3000);
  }

  if ('commandForElement' in copyButton) {
    coupon.addEventListener('command', (event) => {
      if (event.command === '--copy') copyCode();
    });
  } else {
    copyButton.addEventListener('click', copyCode);
  }

  // Omit the long keyword lists that follow the product names in this campaign.
  function shortTitle(title) {
    return title?.split('.')[0].replace(/^Natural /, '') || 'View product';
  }

  // The campaign stores old prices. Resolve its selected variants in the shopper's
  // current Shopify market, only after signup. Keep the product link if lookup fails.
  async function showPick(product) {
    const { productUrl, productVariant } = product.dataset;
    const handle = productUrl?.match(/\/products\/([\w-]+)/)?.[1];
    if (!handle || !/^\d+$/.test(productVariant)) return;
    const path = (window.Shopify?.routes?.root || '/') + 'products/' + handle;
    const item = document.getElementById('WelcomePick').content.firstElementChild.cloneNode(true);
    const title = item.querySelector('strong');
    const image = item.querySelector('img');
    const add = item.querySelector('button');
    item.querySelector('a').href = path + '?variant=' + productVariant;
    title.textContent = shortTitle(product.querySelector('[data-product-role="title"]')?.textContent);
    const src = product.querySelector('[data-product-role="image"]')?.src;
    if (src) {
      const thumbnail = new URL(src);
      if (thumbnail.hostname === 'cdn.shopify.com') thumbnail.searchParams.set('width', '192');
      image.src = thumbnail.href;
    } else {
      image.hidden = true;
    }
    picks.querySelector('ul').append(item);
    picks.hidden = false;
    try {
      const response = await fetch(path + '.js');
      if (!response.ok) return;
      const data = await response.json();
      const variant = data.variants.find((v) => String(v.id) === productVariant);
      if (!variant || !item.isConnected) return;
      title.textContent = shortTitle(data.title);
      const currency = window.Shopify.currency.active;
      const price = new Intl.NumberFormat(document.documentElement.lang || 'en', {
        style: 'currency', currency, currencyDisplay: 'narrowSymbol',
        minimumFractionDigits: 0
      }).format(variant.price / 100) + '\u00a0' + currency;
      if (variant.title !== 'Default Title') item.querySelector('small').textContent = variant.title;
      item.querySelector('b').textContent = variant.available ? price : 'Sold out';

      // OptiMonk handles adding this exact variant, conversion tracking and cart events.
      const settings = JSON.parse(product.closest('.om-product').dataset.settings);
      if (!variant.available || settings.clickAction !== 'add-to-cart') return;
      add.hidden = false;
      add.setAttribute('aria-label', 'Add ' + title.textContent + ' to cart');
      add.addEventListener('click', () => product.click());
      addButtons.set(product, add);
    } catch {
      // Do not substitute a stale price or an unverified add-to-cart action.
    }
  }

  function syncReceipt(step, code) {
    if (coupon.textContent !== code) coupon.textContent = code;
    if (!picks) return;
    if (current !== step) {
      addButtons.clear();
      picks.hidden = true;
      picks.querySelector('ul').replaceChildren();
      step.querySelectorAll('.om-product-holder[data-product-variant]').forEach(showPick);
    }
    addButtons.forEach((button, product) => {
      const added = product.querySelector('.fa-check');
      if (added || product.querySelector('.fa-spinner')) {
        button.disabled = true;
        const label = added ? 'Added' : 'Adding…';
        if (button.textContent !== label) {
          button.textContent = label;
          button.setAttribute('aria-label', label);
        }
      }
    });
  }

  function restore() {
    if (!current) return;
    // Return the canvas to OptiMonk on dismissal or an unrecognised step.
    viewport?.removeEventListener('resize', fit);
    viewport?.removeEventListener('scroll', fit);
    addButtons.clear();
    clearTimeout(copyTimer);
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
    const confirmed = step.id === 'pge_SrwhtjCmn5Y';
    const buttons = step.querySelectorAll('.om-button');
    const input = step.querySelector('input[type="email"]');
    if (!/(^|\D)10\s*%/.test(step.querySelector('.om-text')?.textContent)) return restore();
    if (confirmed) {
      const code = step.querySelector('.om-coupon-text')?.textContent.trim();
      if (!code) return restore();
      syncReceipt(step, code);
    } else if (email) {
      if (!input || buttons.length !== 1 || buttons[0].id !== 'ele_9-7la0FPLhL') return restore();
    } else if (step.id !== 'pge_2itrNwoXiJD' || buttons.length !== 2 || buttons[1].id !== 'ele_4PeYdJqGkKJ') {
      return restore();
    }

    // Surface the provider's tooltip in the dialog flow, including for screen readers.
    const feedback = step.querySelector('[data-balloon-visible="1"]')?.dataset.balloon || '';
    if (error.textContent !== feedback) error.textContent = feedback;
    input?.setAttribute('aria-invalid', String(Boolean(feedback)));
    if (step === current) return;

    current = step;
    clearTimeout(copyTimer);
    status.textContent = '';
    content.hidden = confirmed;
    receipt.hidden = !confirmed;
    dialog.classList.toggle('is-confirmed', confirmed);
    const prefix = confirmed ? 'WelcomeReceipt' : 'WelcomeOffer';
    dialog.setAttribute('aria-labelledby', prefix + 'Title');
    dialog.setAttribute('aria-describedby', prefix + 'Description');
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
      content.append(canvas);
      viewport?.addEventListener('resize', fit);
      viewport?.addEventListener('scroll', fit);
      dialog.showModal();
    } else {
      (confirmed ? copyButton : input || closeButton).focus({ preventScroll: true });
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
