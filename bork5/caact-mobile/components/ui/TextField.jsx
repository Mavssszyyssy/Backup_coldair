// components/ui/TextField.jsx
import React, { forwardRef, useId, useState } from "react";
import {
  InputAccessoryView,
  Keyboard,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { COLORS, RADIUS, SPACING, TYPE } from "../../constants/theme";
import { PH_MOBILE_NATIONAL_INPUT_ERROR, sanitizePhoneFieldInput, sanitizePhMobileNationalInput } from "../../utils/authValidation";
import { sanitizeUnsupportedTextInput } from "../../utils/textFieldValidation";

const TextField = forwardRef(function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  helperText,
  keyboardType,
  autoCapitalize,
  showKeyboardDone = false,
  translate = (text) => text,
  inputAccessoryViewID,
  onSubmitEditing,
  returnKeyType,
  blurOnSubmit,
  onFocus,
  onBlur,
  style,
  maxLength = 160,
  fixedPrefix,
  onInputErrorChange,
  ...props
}, forwardedRef) {
  const generatedId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const accessoryId = inputAccessoryViewID || `coldair-keyboard-${generatedId}`;
  const usesAccessory = Platform.OS === "ios" && showKeyboardDone;
  const [focused, setFocused] = useState(false);
  const [blockedInputError, setBlockedInputError] = useState("");
  const handleChangeText = (nextValue) => {
    if (fixedPrefix === "+63") {
      const nationalNumber = sanitizePhMobileNationalInput(nextValue);
      if (nationalNumber === null) {
        setBlockedInputError(PH_MOBILE_NATIONAL_INPUT_ERROR);
        onInputErrorChange?.(true);
        return;
      }
      setBlockedInputError("");
      onInputErrorChange?.(false);
      onChangeText?.(nationalNumber);
      return;
    }
    if (keyboardType === "phone-pad" && sanitizePhoneFieldInput(nextValue, value) !== nextValue) {
      setBlockedInputError("Use digits and standard phone formatting only.");
      return;
    }
    if (keyboardType !== "phone-pad" && sanitizeUnsupportedTextInput(nextValue, value, { multiline: Boolean(props.multiline) }) !== nextValue) {
      setBlockedInputError("Emojis and unsupported characters are not allowed here.");
      return;
    }
    setBlockedInputError("");
    onChangeText?.(nextValue);
  };
  const displayedError = blockedInputError || error;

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

      <View style={{ position: "relative" }}>
        {fixedPrefix ? (
          <Text
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={{ position: "absolute", zIndex: 1, left: SPACING.md, top: 15, color: COLORS.textSecondary, fontSize: TYPE.body.fontSize }}
          >
            {fixedPrefix}
          </Text>
        ) : null}
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={fixedPrefix === "+63" ? "The +63 country code is fixed. Enter the 10-digit mobile number without the leading zero." : undefined}
          ref={forwardedRef}
          value={value}
          maxLength={fixedPrefix ? 32 : maxLength}
          onChangeText={handleChangeText}
          placeholder={placeholder}
          placeholderTextColor={COLORS.textSecondary}
          keyboardType={keyboardType ?? "default"}
          autoCapitalize={autoCapitalize ?? (props.secureTextEntry ? "none" : "sentences")}
          autoCorrect={props.secureTextEntry ? false : undefined}
          spellCheck={props.secureTextEntry ? false : undefined}
          inputAccessoryViewID={usesAccessory ? accessoryId : inputAccessoryViewID}
          onSubmitEditing={onSubmitEditing || (showKeyboardDone ? Keyboard.dismiss : undefined)}
          returnKeyType={returnKeyType || (showKeyboardDone ? "done" : undefined)}
          blurOnSubmit={showKeyboardDone || blurOnSubmit}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            {
              backgroundColor: COLORS.surface,
              borderRadius: RADIUS.md,
              paddingHorizontal: SPACING.md - 2,
              paddingLeft: fixedPrefix ? 58 : undefined,
              paddingVertical: SPACING.md - 2,
              borderColor: displayedError ? COLORS.danger : focused ? COLORS.borderFocus : COLORS.borderInput,
              borderWidth: focused || displayedError ? 1.5 : 1,
              fontSize: TYPE.body.fontSize,
              color: COLORS.textPrimary,
              minHeight: 50,
            },
            style,
          ]}
          {...props}
        />
      </View>

      {displayedError ? (
        <Text
          style={[TYPE.caption, {
            color: COLORS.danger,
            marginTop: SPACING.xs,
          }]}
        >
          {translate(displayedError)}
        </Text>
      ) : helperText ? (
        <Text
          style={[TYPE.caption, {
            color: COLORS.textSecondary,
            marginTop: SPACING.xs,
          }]}
        >
          {helperText}
        </Text>
      ) : null}

      {usesAccessory ? (
        <InputAccessoryView nativeID={accessoryId}>
          <View
            style={{
              minHeight: 44,
              alignItems: "flex-end",
              justifyContent: "center",
              paddingHorizontal: SPACING.md,
              backgroundColor: COLORS.surface,
              borderTopWidth: 1,
              borderTopColor: COLORS.border,
            }}
          >
            <Pressable
              onPress={Keyboard.dismiss}
              accessibilityRole="button"
              accessibilityLabel={translate("Close keyboard")}
              hitSlop={10}
              style={{ paddingHorizontal: SPACING.sm, paddingVertical: SPACING.xs }}
            >
              <Text style={[TYPE.label, { color: COLORS.primary }]}>
                {translate("Done")}
              </Text>
            </Pressable>
          </View>
        </InputAccessoryView>
      ) : null}
    </View>
  );
});

export default TextField;
