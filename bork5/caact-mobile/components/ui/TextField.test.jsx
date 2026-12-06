import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import TextField from "./TextField";

test("fixed +63 phone input reports rejected letters and clears the error on valid digits", async () => {
  const onChangeText = jest.fn();
  const onInputErrorChange = jest.fn();
  const { getByLabelText } = await render(
    <TextField
      label="Delivery mobile number"
      value="9123456789"
      fixedPrefix="+63"
      keyboardType="phone-pad"
      onChangeText={onChangeText}
      onInputErrorChange={onInputErrorChange}
    />,
  );

  await fireEvent.changeText(getByLabelText("Delivery mobile number"), "abc09123456789");
  expect(onInputErrorChange).toHaveBeenLastCalledWith(true);
  expect(onChangeText).not.toHaveBeenCalled();

  await fireEvent.changeText(getByLabelText("Delivery mobile number"), "+63 912-345-6789");
  expect(onInputErrorChange).toHaveBeenLastCalledWith(false);
  expect(onChangeText).toHaveBeenLastCalledWith("9123456789");
}, 20000);
