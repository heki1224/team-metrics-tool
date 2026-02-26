import { mockDeep, mockReset } from 'vitest-mock-extended';
import { PrismaClient } from '../../app/generated/prisma/client';

// ディープモックされたPrismaClientインスタンスを生成
export const prismaMock = mockDeep<PrismaClient>();

// 各テストの前にモックの呼び出し履歴と戻り値設定をリセットするための関数
export const resetPrismaMock = () => {
    mockReset(prismaMock);
};
