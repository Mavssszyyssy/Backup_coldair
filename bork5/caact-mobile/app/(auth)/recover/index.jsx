// app/(auth)/recover/index.jsx
// Email recovery begins here and is available to every account role.
import { useRouter } from "expo-router";
import { useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";

import Button from "../../../components/ui/Button";
import Card from "../../../components/ui/Card";
import PageHeader from "../../../components/ui/PageHeader";
import TextField from "../../../components/ui/TextField";
import KeyboardAwareScrollView from "../../../components/ui/KeyboardAwareScrollView";
import { COLORS, SPACING } from "../../../constants/theme";
import { validateRecoveryIdentifier } from "../../../utils/authValidation";

export default function RecoverScreen() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [errors, setErrors] = useState({});

  const handleSubmit = () => {
    const nextErrors = {};

    const identifierError = validateRecoveryIdentifier(identifier);
    if (identifierError) nextErrors.identifier = identifierError;

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    // The backend sends the reset OTP through its configured email provider
    // channel.  Go directly to the working code-and-password step.
    router.push({
      pathname: "/recover/factor/1",
      params: { identifier: identifier.trim().toLowerCase() },
    });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <KeyboardAwareScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          padding: SPACING.md,
        }}
      >
        <PageHeader
          title="Reset Password"
          subtitle="Use your registered email or unique account login ID"
          color={COLORS.primary}
          onBack={() => router.push("/sign-in")}
        />

        <Card>
          <TextField
            maxLength={254}
            label="Email or Account Login ID"
            value={identifier}
            onChangeText={(v) => {
              setIdentifier(v);
              setErrors((prev) => ({ ...prev, identifier: "" }));
            }}
            placeholder="you@example.com or tech.cavite.name"
            error={errors.identifier}
            autoCapitalize="none"
          />
        </Card>

        <Button title="Continue" onPress={handleSubmit} variant="primary" />

        <Button
          title="Back to Login"
          onPress={() => router.push("/sign-in")}
          variant="ghost"
          size="sm"
          style={{ marginTop: SPACING.sm }}
        />
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}
