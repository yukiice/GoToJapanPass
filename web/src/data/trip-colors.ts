const colors = ['#C9402C', '#1B5496', '#00765C', '#8854A2', '#A46004', '#AD3368', '#126E81'];
export const tripColor = (day: number) => colors[(day - 1) % colors.length];
