import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button, ErrorText, TextField } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage, supabase } from '@/lib/supabase';

export default function LoginScreen() {
  const theme = useTheme();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendCode = async () => {
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: true },
    });
    setBusy(false);
    if (error) setError(errorMessage(error));
    else setStep('code');
  };

  const verify = async () => {
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: 'email',
    });
    setBusy(false);
    // Ved suksess bytter rotnavigasjonen automatisk til appen.
    if (error) setError(errorMessage(error));
  };

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        style={[styles.flex, styles.container]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ThemedText type="subtitle">Handleliste</ThemedText>
        <ThemedText themeColor="textSecondary">
          {step === 'email'
            ? 'Logg inn med e-postadressen din. Du får en engangskode på e-post.'
            : `Skriv inn koden vi sendte til ${email.trim()}.`}
        </ThemedText>

        {step === 'email' ? (
          <View style={styles.form}>
            <TextField
              placeholder="navn@eksempel.no"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              onSubmitEditing={sendCode}
              returnKeyType="send"
            />
            <Button title="Send kode" onPress={sendCode} loading={busy} disabled={!email.includes('@')} />
          </View>
        ) : (
          <View style={styles.form}>
            <TextField
              placeholder="123456"
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={10}
              onSubmitEditing={verify}
            />
            <Button title="Logg inn" onPress={verify} loading={busy} disabled={code.trim().length < 6} />
            <Button
              title="Bruk en annen e-post"
              variant="secondary"
              onPress={() => {
                setStep('email');
                setCode('');
                setError(null);
              }}
            />
          </View>
        )}
        <ErrorText>{error}</ErrorText>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: Spacing.four, gap: Spacing.three, justifyContent: 'center' },
  form: { gap: Spacing.two },
});
