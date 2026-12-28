import type { AlertButton } from 'react-native';

/**
 * react-native-web sin Alert gjør ingenting, så på web brukes nettleserens dialoger.
 * Samme API som React Native: med en «hovedknapp» (ikke cancel) vises confirm(), ellers alert().
 */
export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[]) {
    const text = message ? `${title}\n\n${message}` : title;
    const action = buttons?.find((b) => b.style !== 'cancel');
    const cancel = buttons?.find((b) => b.style === 'cancel');
    if (buttons && buttons.length > 1 && action) {
      if (window.confirm(text)) action.onPress?.();
      else cancel?.onPress?.();
      return;
    }
    window.alert(text);
    buttons?.[0]?.onPress?.();
  },
};
