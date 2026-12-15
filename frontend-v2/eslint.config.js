import js from '@eslint/js'
import globals from 'globals'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    rules: { ...reactHooks.configs.recommended.rules, ...jsxA11y.flatConfigs.recommended.rules,
      // Autofokus ist bewusst und nur für Maus/Trackpad erlaubt (`useAutofocusAllowed`, Regel in docs/frontend-ux.md).
      'jsx-a11y/no-autofocus': 'off',
      // `Input` ist unser Wrapper um `<input>`; Beschriftungstext liegt teils in verschachtelten Elementen.
      'jsx-a11y/label-has-associated-control': ['error', { controlComponents: ['Input', 'NativeSelect', 'Textarea'], depth: 4 }],
    },
  },
)
