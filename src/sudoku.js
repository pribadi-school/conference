const size = 6
const width = 3
const height = 2
const digits = [1,2,3,4,5,6]

function generator(seed) {
  let state = seed % 2147483647 || 1
  return () => (state = state * 16807 % 2147483647) / 2147483647
}

function shuffled(values,random) {
  const result = [...values]
  for (let i=result.length-1;i>0;i--) {
    const j = Math.floor(random()*(i+1))
    ;[result[i],result[j]] = [result[j],result[i]]
  }
  return result
}

function choices(grid, index) {
  const row = Math.floor(index/size)
  const col = index%size
  const boxRow = Math.floor(row/height)*height
  const boxCol = Math.floor(col/width)*width
  const used = new Set()
  for (let i=0;i<size;i++) {
    used.add(grid[row*size+i])
    used.add(grid[i*size+col])
    used.add(grid[(boxRow+Math.floor(i/width))*size+boxCol+i%width])
  }
  return digits.filter(d=>!used.has(d))
}

function solve(puzzle, limit=1) {
  const grid = Array.from(puzzle,Number)
  let count = 0
  let solution = null
  function search() {
    let index=-1
    let next
    for (let i=0;i<grid.length;i++) {
      if (grid[i]) continue
      const candidates=choices(grid,i)
      if (!candidates.length) return
      if (!next || candidates.length<next.length) {
        index=i
        next=candidates
      }
    }
    if (index===-1) {
      count++
      solution ||= grid.join('')
      return
    }
    for (const candidate of next) {
      grid[index]=candidate
      search()
      if (count>=limit) break
    }
    grid[index]=0
  }
  search()
  return { count,solution }
}

function createSudoku(seed) {
  const random = generator(seed*7+13)
  const symbols = shuffled(digits,random)
  const lines = (groups,within) => shuffled(Array.from({length:groups},(_,i)=>i),random)
    .flatMap(g=>shuffled(Array.from({length:within},(_,i)=>g*within+i),random))
  const rows = lines(3,height)
  const columns = lines(2,width)
  const grid = rows.flatMap(row=>columns.map(col=>symbols[(row%height*width+Math.floor(row/height)+col)%size]))
  for (const index of shuffled(Array.from({length:36},(_,i)=>i),random)) {
    if (grid.filter(n=>n===0).length===18) break
    const value = grid[index]
    grid[index]=0
    if (solve(grid,2).count!==1) grid[index]=value
  }
  return grid.join('')
}

module.exports={ createSudoku, solve, generator, shuffled }
