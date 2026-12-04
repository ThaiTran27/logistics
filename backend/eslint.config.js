const globals = require('globals');

// Chỉ bật các quy tắc bắt lỗi chạy thật (biến chưa khai báo, gán lại hằng số, code không chạy tới…),
// không áp quy tắc định dạng để không phải sửa hàng loạt code đang ổn định.
module.exports = [
  {
    ignores: ['node_modules/**', 'public/**', 'shortbread-tilemaker/**', 'map-config/**']
  },
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'commonjs',
      globals: { ...globals.node }
    },
    rules: {
      'no-undef': 'error',
      'no-const-assign': 'error',
      'no-dupe-keys': 'error',
      'no-dupe-args': 'error',
      'no-unreachable': 'error',
      'no-self-assign': 'error',
      'no-unsafe-finally': 'error',
      'use-isnan': 'error',
      'valid-typeof': 'error',
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }]
    }
  },
  {
    files: ['tests/**/*.js'],
    languageOptions: {
      sourceType: 'module',
      globals: { ...globals.node, ...globals.vitest }
    }
  }
];
