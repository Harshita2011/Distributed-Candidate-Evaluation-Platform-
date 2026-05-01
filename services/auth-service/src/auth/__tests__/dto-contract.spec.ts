import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { LoginDto, TransitionDto } from '../dto';

describe('auth payload contracts', () => {
  it('rejects weak login payload', () => {
    const dto = plainToInstance(LoginDto, { email: 'bad', password: '123' });
    const errors = validateSync(dto);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('accepts transition payload with UUID identifiers', () => {
    const dto = plainToInstance(TransitionDto, {
      candidateId: '2f53f4af-6b06-4559-a67a-82fdff74ceee',
      sessionId: '9f49748b-525a-4fc5-8ff4-a7b6d6f038ca',
    });
    const errors = validateSync(dto);
    expect(errors).toHaveLength(0);
  });
});
