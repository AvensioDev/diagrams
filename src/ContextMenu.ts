export type ContextMenuAction = {
  kind: 'action'
  label: string
  title?: string
  handler: () => void
}

export type ContextMenuSubAction = {
  icon: string
  label: string
  title?: string
  handler: () => void
  closeOnSelect?: boolean
}

export type ContextMenuGroup = {
  kind: 'group'
  label: string
  subActions: ContextMenuSubAction[]
}

export type ContextMenuItem = ContextMenuAction | ContextMenuGroup

export class ContextMenu {
  currentMenu!: HTMLMenuElement
  private opener?: Element

  constructor() {
    this.createMenu()
    this.ensureStyles()
  }

  addActionItem(text: string, handler: (event: MouseEvent) => void, title?: string) {
    const item = this.createMenuItem(text, handler, title)
    this.currentMenu.append(item)
  }

  addGroupItem(label: string, subActions: ContextMenuSubAction[]) {
    if (!subActions.length) return
    if (subActions.length > 7) {
      throw new Error('Context menu group cannot exceed 7 sub-actions')
    }
    const item = this.createMenuGroup(label, subActions)
    this.currentMenu.append(item)
  }

  clear() {
    this.close()
    this.resetItems()
  }

  private createMenu() {
    this.currentMenu = document.createElement('menu')
    this.currentMenu.style.minWidth = '240px'
    this.currentMenu.style.position = 'fixed'
    this.currentMenu.style.top = '0'
    this.currentMenu.style.left = '0'
    this.currentMenu.style.zIndex = '1000'
    this.currentMenu.setAttribute('aria-label', 'Context actions')
    this.currentMenu.addEventListener('contextmenu', event => event.preventDefault())
    this.currentMenu.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        this.close(true)
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const buttons = Array.from(this.currentMenu.querySelectorAll('button'))
        const index = buttons.findIndex(button => button === document.activeElement)
        buttons[(index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus()
      }
    })
    this.currentMenu.classList.add('context-menu', 'av-context-menu')
  }

  setItems(items: readonly ContextMenuItem[]) {
    this.resetItems()
    for (const item of items) {
      if (item.kind === 'action') this.addActionItem(item.label, item.handler, item.title)
      else this.addGroupItem(item.label, item.subActions)
    }
  }

  private outside = (event: Event) => {
    if (!this.currentMenu.contains(event.target as Node)) this.close()
  }

  close(restoreFocus = false) {
    document.removeEventListener('pointerdown', this.outside, true)
    document.removeEventListener('focusin', this.outside, true)
    this.currentMenu.remove()
    if (restoreFocus && (this.opener instanceof HTMLElement || this.opener instanceof SVGElement)) this.opener.focus()
    this.opener = undefined
  }

  show(x: number, y: number, opener: Element) {
    this.close()
    if (!this.currentMenu.querySelector('button')) return
    this.opener = opener
    const container = opener.closest('svg')?.parentElement
    const host = container instanceof HTMLElement ? container : document.body
    host.append(this.currentMenu)
    const { width, height } = this.currentMenu.getBoundingClientRect()
    this.openAt(Math.max(0, Math.min(x, window.innerWidth - width)), Math.max(0, Math.min(y, window.innerHeight - height)))
    this.currentMenu.querySelector('button')?.focus()
    document.addEventListener('pointerdown', this.outside, true)
    document.addEventListener('focusin', this.outside, true)
  }

  openAt(x: number, y: number) {
    this.currentMenu.style.left = `${x}px`
    this.currentMenu.style.top = `${y}px`
  }

  protected resetItems() {
    this.currentMenu.replaceChildren()
  }

  private createMenuItem(text: string, handler: (event: MouseEvent) => void, title?: string): HTMLLIElement {
    const menuItem = document.createElement('li')

    menuItem.classList.add('context-menu-item')
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = text
    menuItem.append(button)
    if (typeof title === 'string') {
      menuItem.title = title
    }
    menuItem.addEventListener('click', event => {
      this.close(true)
      handler(event)
    })

    return menuItem
  }

  private createMenuGroup(label: string, subActions: ContextMenuSubAction[]): HTMLLIElement {
    const menuItem = document.createElement('li')
    menuItem.classList.add('context-menu-group')

    const title = document.createElement('span')
    title.classList.add('context-menu-group-title')
    title.textContent = label
    menuItem.appendChild(title)

    const actions = document.createElement('div')
    actions.classList.add('context-menu-actions')

    subActions.forEach(action => {
      const button = document.createElement('button')
      button.type = 'button'
      button.classList.add('context-menu-action-button')
      button.title = action.title ?? action.label
      button.setAttribute('aria-label', action.label)
      button.innerHTML = action.icon
      button.addEventListener('click', event => {
        event.stopPropagation()
        action.handler()
        if (action.closeOnSelect) {
          this.close(true)
        }
      })
      actions.appendChild(button)
    })

    menuItem.appendChild(actions)
    return menuItem
  }

  private ensureStyles() {
    const styleId = 'avensio-context-menu-styles'
    if (document.getElementById(styleId)) return
    const style = document.createElement('style')
    style.id = styleId
    style.textContent = `
      .av-context-menu {
        display: block;
        background: var(--av-menu-background, #0f172a);
        color: var(--av-menu-text, #e2e8f0);
        padding: 8px;
        margin: 0;
        border-radius: 12px;
        box-shadow: 0 10px 24px rgba(15, 23, 42, 0.28);
        list-style: none;
        font: 500 14px/1.3 'Space Grotesk', 'Trebuchet MS', sans-serif;
        border: 1px solid rgba(148, 163, 184, 0.25);
      }
      .av-context-menu .context-menu-item {
        padding: 8px 12px;
        border-radius: 8px;
        cursor: pointer;
        user-select: none;
      }
      .av-context-menu .context-menu-item:hover {
        background: rgba(148, 163, 184, 0.15);
      }
      .av-context-menu .context-menu-item > button {
        display: block;
        width: 100%;
        color: inherit;
        background: transparent;
        border: 0;
        text-align: left;
        cursor: pointer;
        font-weight: 600;
      }
      .av-context-menu .context-menu-group {
        display: grid;
        gap: 8px;
        padding: 8px 12px;
      }
      .av-context-menu .context-menu-group-title {
        font-weight: 600;
        color: var(--av-menu-text, #e2e8f0);
      }
      .av-context-menu .context-menu-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .av-context-menu .context-menu-action-button {
        width: 32px;
        height: 32px;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.25);
        background: rgba(148, 163, 184, 0.1);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        cursor: pointer;
        color: var(--av-menu-text, #f8fafc);
      }
      .av-context-menu .context-menu-action-button:hover {
        background: rgba(148, 163, 184, 0.2);
      }
      .av-context-menu .context-menu-action-button svg {
        width: 18px;
        height: 18px;
        display: block;
      }
    `
    document.head.appendChild(style)
  }
}
