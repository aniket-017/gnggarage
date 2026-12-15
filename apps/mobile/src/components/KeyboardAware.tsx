import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { HeaderHeightContext } from 'expo-router/react-navigation';

/**
 * Keyboard handling for the whole app.
 *
 * Expo SDK 53+ apps run edge-to-edge on Android, so the window no longer shrinks when the
 * keyboard opens. These helpers push content above the keyboard on both platforms and
 * scroll the field being typed into so it is never hidden.
 */

const GAP = 24; // space kept between the focused field and the top of the keyboard

/** Live keyboard height in px (0 when hidden). */
export function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener(hideEvt, () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

type Ctx = { ensureFocusedVisible: () => void };
const KeyboardScrollContext = createContext<Ctx | null>(null);

/** Call from a TextInput's onFocus so the nearest KeyboardAwareScroll brings it into view. */
export function useEnsureVisible() {
  return useContext(KeyboardScrollContext)?.ensureFocusedVisible ?? noop;
}
function noop() {}

/**
 * A ScrollView that keeps the focused TextInput above the keyboard.
 * Works inside screens and inside bottom-sheet modals.
 */
export function KeyboardAwareScroll({ children, onScroll, ...props }: ScrollViewProps & { children: ReactNode }) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const keyboardTop = useRef<number | null>(null);

  const ensureFocusedVisible = useCallback(() => {
    // Wait for the keyboard and the layout above it to settle, then measure.
    setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput() as unknown as {
        measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
      } | null;
      const top = keyboardTop.current;
      if (!input?.measureInWindow || top == null) return;
      input.measureInWindow((_x, y, _w, h) => {
        const overlap = y + h + GAP - top;
        if (overlap > 0) {
          ref.current?.scrollTo({ y: offset.current + overlap, animated: true });
        }
      });
    }, Platform.OS === 'android' ? 120 : 60);
  }, []);

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => {
      keyboardTop.current = e.endCoordinates.screenY || Dimensions.get('window').height - e.endCoordinates.height;
      ensureFocusedVisible();
    });
    const hide = Keyboard.addListener(hideEvt, () => {
      keyboardTop.current = null;
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [ensureFocusedVisible]);

  return (
    <KeyboardScrollContext.Provider value={{ ensureFocusedVisible }}>
      <ScrollView
        ref={ref}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'none'}
        scrollEventThrottle={16}
        {...props}
        onScroll={(e) => {
          offset.current = e.nativeEvent.contentOffset.y;
          onScroll?.(e);
        }}
      >
        {children}
      </ScrollView>
    </KeyboardScrollContext.Provider>
  );
}

/**
 * Full-screen form: pushes content above the keyboard (both platforms) and keeps the
 * focused field in view. Accounts for the stack header automatically.
 */
export function KeyboardScreen({
  children,
  style,
  contentContainerStyle,
  scrollProps,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  scrollProps?: ScrollViewProps;
}) {
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={[{ flex: 1 }, style]}>
      <KeyboardAwareScroll contentContainerStyle={contentContainerStyle} {...scrollProps}>
        {children}
      </KeyboardAwareScroll>
    </KeyboardAvoidingView>
  );
}
