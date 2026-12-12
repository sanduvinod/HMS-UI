import { definePreset } from '@primeng/themes';
import Aura from '@primeng/themes/aura';

const sharedColorScheme = {
  primary: {
    color: 'var(--primary)',
    contrastColor: 'var(--primary-contrast)',
    hoverColor: 'var(--primary-hover)',
    activeColor: 'var(--primary-hover)'
  },
  highlight: {
    background: 'var(--primary-soft)',
    focusBackground: 'var(--primary-soft)',
    color: 'var(--primary)',
    focusColor: 'var(--primary-hover)'
  },
  formField: {
    background: 'var(--surface)',
    disabledBackground: 'var(--surface-2)',
    filledBackground: 'var(--surface-2)',
    filledHoverBackground: 'var(--surface-2)',
    filledFocusBackground: 'var(--surface)',
    borderColor: 'var(--border-strong)',
    hoverBorderColor: 'var(--primary)',
    focusBorderColor: 'var(--primary)',
    invalidBorderColor: 'var(--danger)',
    color: 'var(--ink)',
    disabledColor: 'var(--muted)',
    placeholderColor: 'var(--muted)',
    invalidPlaceholderColor: 'var(--danger)',
    floatLabelColor: 'var(--muted)',
    floatLabelFocusColor: 'var(--primary)',
    floatLabelActiveColor: 'var(--muted)',
    floatLabelInvalidColor: 'var(--danger)',
    iconColor: 'var(--muted)',
    shadow: 'var(--shadow-xs)'
  },
  surface: {
    0: 'var(--surface)',
    50: 'var(--bg)',
    100: 'var(--surface-2)',
    200: 'var(--border)',
    300: 'var(--border-strong)',
    400: 'var(--text-disabled)',
    500: 'var(--muted)',
    600: 'var(--ink-2)',
    700: 'var(--ink-2)',
    800: 'var(--ink)',
    900: 'var(--ink)',
    950: 'var(--ink)'
  },
  text: {
    color: 'var(--ink)',
    hoverColor: 'var(--ink)',
    mutedColor: 'var(--muted)',
    hoverMutedColor: 'var(--ink-2)'
  },
  content: {
    background: 'var(--surface)',
    hoverBackground: 'var(--surface-2)',
    borderColor: 'var(--border)',
    color: 'var(--ink)',
    hoverColor: 'var(--ink)'
  },
  overlay: {
    select: {
      background: 'var(--surface)',
      borderColor: 'var(--border-strong)',
      color: 'var(--ink)'
    },
    popover: {
      background: 'var(--surface)',
      borderColor: 'var(--border-strong)',
      color: 'var(--ink)'
    },
    modal: {
      background: 'var(--surface)',
      borderColor: 'var(--border)',
      color: 'var(--ink)'
    }
  },
  list: {
    option: {
      color: 'var(--ink)',
      focusColor: 'var(--ink)',
      focusBackground: 'var(--surface-2)',
      selectedBackground: 'var(--primary-soft)',
      selectedFocusBackground: 'var(--primary-soft)',
      selectedColor: 'var(--primary)',
      selectedFocusColor: 'var(--primary-hover)'
    }
  },
  mask: {
    background: 'var(--scrim)',
    color: 'var(--on-dark)'
  }
};

export const GalenThemePreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: 'var(--primary-soft)',
      100: 'var(--primary-soft)',
      200: 'var(--border)',
      300: 'var(--border-strong)',
      400: 'var(--accent)',
      500: 'var(--primary)',
      600: 'var(--primary-hover)',
      700: 'var(--primary-hover)',
      800: 'var(--nav)',
      900: 'var(--nav)',
      950: 'var(--nav)'
    },
    formField: {
      paddingX: '0.75rem',
      paddingY: '0.625rem',
      borderRadius: 'var(--radius-sm)',
      focusRing: {
        width: '2px',
        style: 'solid',
        color: 'var(--primary-ring)',
        offset: '0px',
        shadow: 'none'
      }
    },
    focusRing: {
      width: '2px',
      style: 'solid',
      color: 'var(--primary-ring)',
      offset: '1px',
      shadow: 'none'
    },
    overlay: {
      select: {
        borderRadius: 'var(--radius-sm)',
        shadow: 'var(--shadow-lg)'
      },
      popover: {
        borderRadius: 'var(--radius-sm)',
        shadow: 'var(--shadow-lg)'
      },
      modal: {
        borderRadius: 'var(--radius)',
        shadow: 'var(--shadow-lg)'
      }
    },
    colorScheme: {
      light: sharedColorScheme,
      dark: sharedColorScheme
    }
  },
  components: {
    floatlabel: {
      root: {
        color: 'var(--muted)',
        focusColor: 'var(--primary)',
        activeColor: 'var(--muted)',
        invalidColor: 'var(--danger)'
      },
      on: {
        active: {
          background: 'var(--surface)'
        }
      }
    },
    datatable: {
      header: {
        background: 'var(--surface-2)',
        color: 'var(--ink)',
        borderColor: 'var(--border)'
      },
      headerCell: {
        background: 'var(--surface-2)',
        hoverBackground: 'var(--surface-2)',
        selectedBackground: 'var(--primary-soft)',
        color: 'var(--ink-2)',
        hoverColor: 'var(--ink)',
        selectedColor: 'var(--primary)',
        borderColor: 'var(--border)'
      },
      row: {
        background: 'var(--surface)',
        hoverBackground: 'var(--surface-hover)',
        selectedBackground: 'var(--primary-soft)',
        color: 'var(--ink)',
        hoverColor: 'var(--ink)',
        selectedColor: 'var(--primary)'
      },
      bodyCell: {
        borderColor: 'var(--border)'
      }
    },
    checkbox: {
      root: {
        background: 'var(--surface)',
        checkedBackground: 'var(--primary)',
        checkedHoverBackground: 'var(--primary-hover)',
        borderColor: 'var(--border-strong)',
        hoverBorderColor: 'var(--primary)',
        checkedBorderColor: 'var(--primary)',
        checkedHoverBorderColor: 'var(--primary-hover)'
      },
      icon: {
        checkedColor: 'var(--primary-contrast)',
        checkedHoverColor: 'var(--primary-contrast)'
      }
    },
    radiobutton: {
      root: {
        background: 'var(--surface)',
        checkedBackground: 'var(--primary)',
        checkedHoverBackground: 'var(--primary-hover)',
        borderColor: 'var(--border-strong)',
        hoverBorderColor: 'var(--primary)',
        checkedBorderColor: 'var(--primary)',
        checkedHoverBorderColor: 'var(--primary-hover)'
      },
      icon: {
        checkedColor: 'var(--primary-contrast)',
        checkedHoverColor: 'var(--primary-contrast)'
      }
    },
    toggleswitch: {
      root: {
        background: 'var(--border-strong)',
        hoverBackground: 'var(--muted)',
        checkedBackground: 'var(--primary)',
        checkedHoverBackground: 'var(--primary-hover)'
      },
      handle: {
        background: 'var(--surface)',
        hoverBackground: 'var(--surface)',
        checkedBackground: 'var(--primary-contrast)',
        checkedHoverBackground: 'var(--primary-contrast)'
      }
    },
    skeleton: {
      root: {
        background: 'var(--surface-2)',
        animationBackground: 'var(--surface-hover)'
      }
    },
    datepicker: {
      panel: {
        background: 'var(--surface)',
        borderColor: 'var(--border-strong)',
        color: 'var(--ink)'
      },
      header: {
        background: 'var(--surface)',
        borderColor: 'var(--border)',
        color: 'var(--ink)'
      },
      today: {
        background: 'var(--primary-soft)',
        color: 'var(--primary)'
      }
    }
  }
});
