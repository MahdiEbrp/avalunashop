// Zero, one and minus one are conventional neutral values and indexes.
// Semantic thresholds and limits belong in meaningfully named constants.
export const magicNumbersPolicy = {
   ignore: [0, 1, -1],
   ignoreEnums: true,
   ignoreNumericLiteralTypes: true,
   ignoreReadonlyClassProperties: true,
}
