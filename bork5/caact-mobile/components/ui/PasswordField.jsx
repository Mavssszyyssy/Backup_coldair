// components/ui/PasswordField.jsx
import React, { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS, RADIUS, SPACING, TYPE } from "../../constants/theme";
import { assessPassword, PASSWORD_HINT, PASSWORD_INPUT_MAX_LENGTH, sanitizePasswordInput } from "../../utils/passwordStrength";

export default function PasswordField({
  label,
  value,
  onChangeText,
  error,
  placeholder,
  maxLength = PASSWORD_INPUT_MAX_LENGTH,
  style,
  editable = true,
  showRequirements = false,
  enforcePolicy = false,
  passwordIdentity,
  translate = (message) => message,
}) {
  const [visible, setVisible] = useState(false);
  const [blockedInputError, setBlockedInputError] = useState("");
  const assessment = showRequirements && value ? assessPassword(value, passwordIdentity) : null;
  const passwordError = error || assessment?.error;
  const guidance = error ? "" : assessment?.error || (!assessment ? PASSWORD_HINT : "");

  return (
    <View style={{ marginBottom: SPACING.sm + 6 }}>
      {label ? (
        <Text
          style={[TYPE.label, {
            color: COLORS.textPrimary,
            marginBottom: SPACING.xs + 2,
          }]}
        >
          {label}
        </Text>
      ) : null}

      <View
        style={[
          {
            backgroundColor: COLORS.surface,
            borderRadius: RADIUS.md,
            borderWidth: 1,
            borderColor: passwordError ? COLORS.danger : COLORS.borderInput,
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: SPACING.md - 2,
          },
          style,
        ]}
      >
        <TextInput
          accessibilityLabel={label}
          editable={editable}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          value={value}
          onChangeText={(nextValue) => {
            if (enforcePolicy && sanitizePasswordInput(nextValue, value) !== nextValue) {
              setBlockedInputError("New passwords cannot contain spaces, emojis, or invisible characters.");
              return;
            }
            setBlockedInputError("");
            onChangeText?.(nextValue);
          }}
          secureTextEntry={!visible}
          autoComplete={enforcePolicy || showRequirements ? "new-password" : undefined}
          maxLength={maxLength}
          placeholder={placeholder}
          placeholderTextColor={COLORS.textSecondary}
          style={{
            flex: 1,
            paddingVertical: SPACING.md - 2,
            fontSize: TYPE.body.fontSize,
            color: COLORS.textPrimary,
          }}
        />
        <Pressable onPress={() => setVisible((v) => !v)} hitSlop={8}
          disabled={!editable} accessibilityRole="button"
          accessibilityLabel={`${visible ? "Hide" : "Show"} ${(label || "password").toLowerCase()}`}
          style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}>
          <Ionicons
            name={visible ? "eye-outline" : "eye-off-outline"}
            size={20}
            color={COLORS.textSecondary}
          />
        </Pressable>
      </View>

      {showRequirements && assessment ? (
        <Text style={[TYPE.caption, { color: passwordError ? COLORS.danger : COLORS.primary, marginTop: SPACING.xs }]}>
          {translate("Strength:")} {translate(assessment.label)}
        </Text>
      ) : null}
      {showRequirements && guidance ? (
        <Text style={[TYPE.caption, { color: passwordError ? COLORS.danger : COLORS.textSecondary, marginTop: SPACING.xs }]}>
          {translate(guidance)}
        </Text>
      ) : null}
      {blockedInputError ? (
        <Text style={[TYPE.caption, { color: COLORS.danger, marginTop: SPACING.xs }]}>
          {translate(blockedInputError)}
        </Text>
      ) : null}
      {error ? (
        <Text
          style={[TYPE.caption, {
            color: COLORS.danger,
            marginTop: SPACING.xs,
          }]}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
