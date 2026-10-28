import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from 'antd';
import { cartTotals } from './cartState';
export default function Cart({items, onQuantity, onRemove}) {
    const totals = cartTotals(items);
    return <div><h1>Shopping Cart</h1>
        {!items.length ? <p>Your cart is empty. <Link to="/">Browse products</Link></p> : <div>
            {items.map(item => <div className="card" key={item.productId}><div className="card-content">
                <h2>{item.productName}</h2>
                <p>Unit price: {item.productPrice == null ? 'Unavailable' : item.productPrice}</p>
                <Button aria-label={'Decrease ' + item.productName} disabled={item.quantity <= 1} onClick={() => onQuantity(item.productId, -1)}>−</Button>
                <span> Quantity: {item.quantity} </span>
                <Button aria-label={'Increase ' + item.productName} onClick={() => onQuantity(item.productId, 1)}>+</Button>
                <p>Subtotal: {item.productPrice == null ? 'Unavailable' : (item.productPrice * item.quantity).toFixed(2)}</p>
                <Button onClick={() => onRemove(item.productId)}>Remove</Button>
            </div></div>)}
            <p>Total quantity: {totals.quantity}</p>
            <p>{totals.missingPrice ? 'Total of priced items' : 'Total price'}: {totals.price.toFixed(2)}</p>
            {totals.missingPrice && <p>Some product prices are unavailable.</p>}
            <Link to="/">Continue shopping</Link>
        </div>}
    </div>;
}
